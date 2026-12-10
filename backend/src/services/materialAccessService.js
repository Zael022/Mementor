import { CourseTeacher, Enrollment, Lesson, Material, MaterialComment, MaterialPermission, User, sequelize } from '../models/index.js';
import { forbidden, invalid, notFound } from '../utils/AppError.js';
import { revisarTexto } from '../utils/communityFilter.js';
import { clock } from '../utils/clock.js';
import { getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';

// Permisos por material (componentes 09–11).
// Roles de mayor a menor: owner > editor > commenter > viewer. «Viewer» siempre lee y descarga:
// nadie con acceso al curso queda por debajo. Solo el dueño (quien lo subió) y la dirección administran permisos.
export const ROLES_MATERIAL = ['owner', 'editor', 'commenter', 'viewer'];
const RANGO = { viewer: 0, commenter: 1, editor: 2, owner: 3 };
const ROLES_PERSONAL = ['teacher', 'institution_admin'];

// Rol efectivo de la persona en un material, sabiendo ya su acceso al curso.
export function rolEfectivo(user, material, { canEdit, explicito = null }) {
  if (user.role === 'institution_admin' || material.uploadedBy === user.id) return 'owner';
  if (explicito) return explicito;
  if (canEdit) return 'editor';
  return material.commentPolicy === 'restricted' ? 'viewer' : 'commenter';
}

export const puedeComentar = (rol, politica) => politica !== 'closed' && RANGO[rol] >= RANGO.commenter;
export const puedeModerar = (rol) => RANGO[rol] >= RANGO.editor;
export const puedeAdministrar = (rol) => rol === 'owner';

// Permisos explícitos de una persona en varios materiales, en una sola consulta.
export async function rolesExplicitos(userId, materialIds) {
  if (!materialIds.length) return new Map();
  const filas = await MaterialPermission.findAll({ where: { userId, materialId: materialIds }, attributes: ['materialId', 'role'], raw: true });
  return new Map(filas.map((fila) => [fila.materialId, fila.role]));
}

export async function cuentasDeComentarios(materialIds) {
  if (!materialIds.length) return new Map();
  const filas = await MaterialComment.findAll({
    where: { materialId: materialIds, hiddenAt: null },
    attributes: ['materialId', [sequelize.fn('COUNT', sequelize.col('id')), 'total']],
    group: ['materialId'],
    raw: true,
  });
  return new Map(filas.map((fila) => [fila.materialId, Number(fila.total)]));
}

// Carga el material comprobando el acceso al curso y calcula el rol de la persona.
export async function cargarConRol(user, materialId) {
  const material = materialId ? await Material.findByPk(materialId, { include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'status'] }] }) : null;
  if (!material) throw notFound('Material no encontrado.');
  const { course, canEdit } = await getCourseAccess(user, material.courseId);
  if (!canEdit && material.lesson && material.lesson.status !== 'published') throw notFound('Material no encontrado.');
  const permiso = await MaterialPermission.findOne({ where: { materialId: material.id, userId: user.id }, attributes: ['role'] });
  const rol = rolEfectivo(user, material, { canEdit, explicito: permiso?.role });
  return { material, course, canEdit, rol };
}

// ---------- Administración de permisos ----------
const permisoDto = (fila) => ({
  userId: fila.userId,
  displayName: fila.user?.displayName ?? null,
  personRole: fila.user?.role ?? null,
  role: fila.role,
  updatedAt: fila.updatedAt,
});

export async function listarPermisos(user, materialId) {
  const { material, rol } = await cargarConRol(user, materialId);
  if (!puedeModerar(rol)) throw forbidden('Solo quien edita el material ve sus permisos.');
  const filas = await MaterialPermission.findAll({
    where: { materialId: material.id },
    include: [{ model: User, as: 'user', attributes: ['id', 'displayName', 'role'] }],
    order: [['id', 'ASC']],
  });
  const dueno = await User.findByPk(material.uploadedBy, { attributes: ['id', 'displayName'] });
  return {
    materialId: material.id,
    myRole: rol,
    canManage: puedeAdministrar(rol),
    commentPolicy: material.commentPolicy,
    owner: dueno ? { id: dueno.id, displayName: dueno.displayName } : null,
    permissions: filas.map(permisoDto),
  };
}

// Personas del curso a las que se puede dar permiso (docentes asignados y matrícula activa).
export async function miembrosDelCurso(user, materialId) {
  const { material, rol } = await cargarConRol(user, materialId);
  if (!puedeAdministrar(rol)) throw forbidden('Solo el dueño del material administra sus permisos.');
  const [docentes, matriculas] = await Promise.all([
    CourseTeacher.findAll({ where: { courseId: material.courseId }, attributes: ['userId'], raw: true }),
    Enrollment.findAll({ where: { courseId: material.courseId, status: 'active' }, attributes: ['studentId'], raw: true }),
  ]);
  const ids = [...new Set([...docentes.map((d) => d.userId), ...matriculas.map((m) => m.studentId)])].filter((id) => id !== material.uploadedBy);
  const personas = ids.length ? await User.findAll({ where: { id: ids }, attributes: ['id', 'displayName', 'role'], order: [['displayName', 'ASC']] }) : [];
  return personas.map((p) => ({ id: p.id, displayName: p.displayName, role: p.role }));
}

async function comprobarMiembro(material, personaId) {
  const persona = await User.findByPk(personaId, { attributes: ['id', 'role', 'institutionId'] });
  if (!persona) throw invalid('La persona no pertenece a este curso.');
  if (persona.id === material.uploadedBy) throw invalid('El dueño ya tiene todos los permisos.');
  if (persona.role === 'institution_admin') throw invalid('La dirección ya administra todos los materiales.');
  if (ROLES_PERSONAL.includes(persona.role)) {
    if (await CourseTeacher.findOne({ where: { courseId: material.courseId, userId: persona.id } })) return persona;
  } else if (await Enrollment.findOne({ where: { courseId: material.courseId, studentId: persona.id, status: 'active' } })) {
    return persona;
  }
  throw invalid('La persona no pertenece a este curso.');
}

export async function otorgarPermiso(user, materialId, personaId, { role }) {
  const { material, rol } = await cargarConRol(user, materialId);
  // Sin delegación: un editor no reparte permisos.
  if (!puedeAdministrar(rol)) throw forbidden('Solo el dueño del material administra sus permisos.');
  const persona = await comprobarMiembro(material, personaId);
  if (role === 'editor' && !ROLES_PERSONAL.includes(persona.role)) throw invalid('Solo un docente del curso puede editar el material.');
  return sequelize.transaction(async (transaction) => {
    const previo = await MaterialPermission.findOne({ where: { materialId: material.id, userId: persona.id }, transaction });
    if (previo) await previo.update({ role, grantedBy: user.id }, { transaction });
    else await MaterialPermission.create({ materialId: material.id, userId: persona.id, role, grantedBy: user.id }, { transaction });
    await recordAudit({
      actor: user, action: 'material.permission_granted', resourceType: 'material', resourceId: material.id,
      metadata: { userId: persona.id, role, previous: previo?.role ?? null }, transaction,
    });
    return { userId: persona.id, role };
  });
}

// Revocar devuelve a la persona al rol por defecto; nunca la deja sin leer si sigue en el curso.
export async function revocarPermiso(user, materialId, personaId) {
  const { material, rol } = await cargarConRol(user, materialId);
  if (!puedeAdministrar(rol)) throw forbidden('Solo el dueño del material administra sus permisos.');
  await sequelize.transaction(async (transaction) => {
    const borrados = await MaterialPermission.destroy({ where: { materialId: material.id, userId: personaId }, transaction });
    if (borrados) {
      await recordAudit({ actor: user, action: 'material.permission_revoked', resourceType: 'material', resourceId: material.id, metadata: { userId: personaId }, transaction });
    }
  });
  return { revoked: true };
}

// Cambia el título o la política de comentarios.
export async function actualizarMaterial(user, materialId, { title, commentPolicy }) {
  const { material, rol } = await cargarConRol(user, materialId);
  if (!puedeModerar(rol)) throw forbidden('No puedes editar este material.');
  if (commentPolicy !== undefined && !puedeAdministrar(rol)) throw forbidden('Solo el dueño del material decide quién comenta.');
  const cambios = {};
  if (title !== undefined) cambios.title = title;
  if (commentPolicy !== undefined) cambios.commentPolicy = commentPolicy;
  await sequelize.transaction(async (transaction) => {
    await material.update(cambios, { transaction });
    await recordAudit({
      actor: user, action: commentPolicy !== undefined ? 'material.comment_policy_changed' : 'material.updated',
      resourceType: 'material', resourceId: material.id, metadata: { fields: Object.keys(cambios), commentPolicy: cambios.commentPolicy ?? undefined }, transaction,
    });
  });
  return { id: material.id, title: material.title, commentPolicy: material.commentPolicy, myRole: rol };
}

// ---------- Comentarios del material ----------
const comentarioDto = (fila, user, moderador) => ({
  id: fila.id,
  parentId: fila.parentId,
  body: fila.hiddenAt && !moderador ? null : fila.body,
  hidden: Boolean(fila.hiddenAt),
  author: fila.author ? { id: fila.author.id, displayName: fila.author.displayName, isStaff: ROLES_PERSONAL.includes(fila.author.role) } : null,
  canDelete: moderador || fila.authorId === user.id,
  canHide: moderador && !fila.hiddenAt,
  createdAt: fila.createdAt,
});

export async function listarComentarios(user, materialId) {
  const { material, rol } = await cargarConRol(user, materialId);
  const moderador = puedeModerar(rol);
  const filas = await MaterialComment.findAll({
    where: { materialId: material.id },
    include: [{ model: User, as: 'author', attributes: ['id', 'displayName', 'role'] }],
    order: [['id', 'ASC']],
    limit: 300,
  });
  // Un comentario oculto solo lo ve la moderación; para el resto desaparece (salvo que tenga respuestas visibles).
  const visibles = moderador ? filas : filas.filter((fila) => !fila.hiddenAt || filas.some((hija) => hija.parentId === fila.id && !hija.hiddenAt));
  return {
    myRole: rol,
    commentPolicy: material.commentPolicy,
    canComment: puedeComentar(rol, material.commentPolicy),
    canModerate: moderador,
    comments: visibles.map((fila) => comentarioDto(fila, user, moderador)),
  };
}

export async function comentar(user, materialId, { body, parentId }) {
  const { material, rol } = await cargarConRol(user, materialId);
  if (!puedeComentar(rol, material.commentPolicy)) {
    throw forbidden(material.commentPolicy === 'closed' ? 'Los comentarios de este material están cerrados.' : 'No tienes permiso para comentar este material.');
  }
  const revision = revisarTexto(body);
  if (revision.bloqueo) throw invalid(revision.bloqueo.message, { code: revision.bloqueo.code });
  let padre = null;
  if (parentId) {
    padre = await MaterialComment.findOne({ where: { id: parentId, materialId: material.id, hiddenAt: null } });
    if (!padre) throw invalid('El comentario al que respondes no existe en este material.');
  }
  const fila = await MaterialComment.create({
    materialId: material.id, courseId: material.courseId, authorId: user.id, parentId: padre ? (padre.parentId || padre.id) : null, body,
  });
  fila.author = user;
  return comentarioDto(fila, user, puedeModerar(rol));
}

async function cargarComentario(user, commentId) {
  const fila = commentId ? await MaterialComment.findByPk(commentId) : null;
  if (!fila) throw notFound('Comentario no encontrado.');
  const { rol } = await cargarConRol(user, fila.materialId);
  return { fila, rol };
}

export async function ocultarComentario(user, commentId) {
  const { fila, rol } = await cargarComentario(user, commentId);
  if (!puedeModerar(rol)) throw forbidden('Solo quien edita el material modera sus comentarios.');
  if (fila.hiddenAt) return { hidden: true };
  await sequelize.transaction(async (transaction) => {
    await fila.update({ hiddenAt: clock.now(), hiddenBy: user.id }, { transaction });
    await recordAudit({ actor: user, action: 'material_comment.hidden', resourceType: 'material_comment', resourceId: fila.id, metadata: { materialId: fila.materialId }, transaction });
  });
  return { hidden: true };
}

export async function borrarComentario(user, commentId) {
  const { fila, rol } = await cargarComentario(user, commentId);
  const propio = fila.authorId === user.id;
  if (!propio && !puedeModerar(rol)) throw forbidden('Solo puedes borrar tus propios comentarios.');
  await sequelize.transaction(async (transaction) => {
    // Las respuestas se van con su comentario.
    await MaterialComment.destroy({ where: { parentId: fila.id }, transaction });
    await fila.destroy({ transaction });
    if (!propio) {
      await recordAudit({ actor: user, action: 'material_comment.deleted', resourceType: 'material_comment', resourceId: fila.id, metadata: { materialId: fila.materialId }, transaction });
    }
  });
}
