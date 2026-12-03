import { Op, UniqueConstraintError } from 'sequelize';
import {
  Course, Enrollment, ForumModerator, Institution, ForumPost, ForumReaction, ForumRoom, ForumSanction, ForumTopic, User, UserPreference, sequelize,
} from '../models/index.js';
import { AppError, conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { APOYO, revisarTexto } from '../utils/communityFilter.js';
import { likeOp } from '../utils/sql.js';
import { recordAudit } from './auditService.js';
import { getCourseAccess, institucionesDelAprendiz } from './accessService.js';
import { createAlert } from './safetyService.js';

// Foros separados (Parte C): «Sala de estudiantes» (de la institución y de cada curso) y «Sala de docentes».
// La sala se deduce del rol en el backend: un estudiante nunca puede dirigirse a la sala de docentes ni al revés.
// La dirección, la auditoría y platform_admin no leen los foros: solo ven alertas (safetyService).

// Parte J2b: el aprendiz público tiene sus propias salas: la «Sala del catálogo» de cada institución
// donde cursa algo y la de su curso público. Nunca entra a las salas del alumnado institucional.
const AUDIENCIA = { student: 'students', teacher: 'teachers', learner: 'learners' };
const POR_PAGINA = 20;
const POR_MINUTO = Number(process.env.FORUM_POSTS_PER_MINUTE ?? 5);

function audienciaDe(user) {
  const audiencia = AUDIENCIA[user.role];
  if (!audiencia || (!user.institutionId && audiencia !== 'learners')) throw forbidden('Los foros son solo para estudiantes y docentes.');
  return audiencia;
}

// Sala a partir de su identificador público: «institucion» o «curso-<id>» (solo estudiantes).
async function salaDesdeSlug(user, slug) {
  const audiencia = audienciaDe(user);
  if (audiencia === 'learners') return salaDelAprendiz(user, slug);
  if (slug === 'institucion') return obtenerSala({ institutionId: user.institutionId, courseId: null, audience: audiencia });
  const coincidencia = /^curso-(\d+)$/.exec(String(slug));
  if (!coincidencia || audiencia !== 'students') throw notFound('Sala no encontrada.');
  const courseId = Number(coincidencia[1]);
  await exigirMatricula(user, courseId);
  return obtenerSala({ institutionId: user.institutionId, courseId, audience: 'students' });
}

async function exigirMatricula(user, courseId) {
  const curso = await Course.findByPk(courseId, { attributes: ['id', 'institutionId', 'status'] });
  const matricula = curso && curso.institutionId === user.institutionId && curso.status === 'published'
    ? await Enrollment.findOne({ where: { courseId, studentId: user.id, status: 'active' } }) : null;
  if (!matricula) throw notFound('Sala no encontrada.');
}

// Salas del aprendiz: «catalogo-<institución>» si cursa algo de esa institución, o «curso-<id>» de su curso público.
async function salaDelAprendiz(user, slug) {
  const catalogo = /^catalogo-(\d+)$/.exec(String(slug));
  if (catalogo) {
    const institutionId = Number(catalogo[1]);
    if (!(await institucionesDelAprendiz(user)).includes(institutionId)) throw notFound('Sala no encontrada.');
    return obtenerSala({ institutionId, courseId: null, audience: 'learners' });
  }
  const curso = /^curso-(\d+)$/.exec(String(slug));
  if (!curso) throw notFound('Sala no encontrada.');
  const { course } = await getCourseAccess(user, Number(curso[1])).catch(() => { throw notFound('Sala no encontrada.'); });
  return obtenerSala({ institutionId: course.institutionId, courseId: course.id, audience: 'learners' });
}

// Las salas se crean la primera vez que alguien entra.
async function obtenerSala({ institutionId, courseId, audience }) {
  const roomKey = courseId ? `c:${courseId}:${audience}` : `i:${institutionId}:${audience}`;
  const existente = await ForumRoom.findOne({ where: { roomKey } });
  if (existente) return existente;
  try {
    return await ForumRoom.create({ institutionId, courseId, audience, roomKey });
  } catch (error) {
    if (error instanceof UniqueConstraintError) return ForumRoom.findOne({ where: { roomKey } });
    throw error;
  }
}

// Verifica que la persona pertenece a la sala (institución, rol y, si es de curso, matrícula activa).
async function exigirSala(user, roomId) {
  const sala = roomId ? await ForumRoom.findByPk(roomId) : null;
  if (user.role === 'learner') {
    if (!sala || sala.audience !== 'learners') throw notFound('No encontrado.');
    return salaDelAprendiz(user, sala.courseId ? `curso-${sala.courseId}` : `catalogo-${sala.institutionId}`);
  }
  if (!sala || sala.institutionId !== user.institutionId || sala.audience !== audienciaDe(user)) throw notFound('No encontrado.');
  if (sala.courseId) await exigirMatricula(user, sala.courseId);
  return sala;
}

const slugDe = (sala) => (sala.courseId ? `curso-${sala.courseId}` : sala.audience === 'learners' ? `catalogo-${sala.institutionId}` : 'institucion');

async function esModerador(user, audiencia) {
  // Las salas del catálogo no tienen moderación interna: los reportes van a la dirección de la institución.
  if (audiencia === 'learners') return false;
  return Boolean(await ForumModerator.count({ where: { institutionId: user.institutionId, userId: user.id, audience: audiencia } }));
}

async function suspensionActiva(userId) {
  return ForumSanction.findOne({ where: { userId, kind: 'suspension', until: { [Op.gt]: clock.now() } }, order: [['until', 'DESC']] });
}

// Antes de publicar: reglas aceptadas, sin suspensión vigente, dentro del límite por minuto y texto que pase el filtro.
async function exigirPublicar(user, textos, { nuevo = true } = {}) {
  const preferencia = await UserPreference.findOne({ where: { userId: user.id }, attributes: ['forumRulesAcceptedAt'] });
  if (!preferencia?.forumRulesAcceptedAt) throw conflict('RULES_NOT_ACCEPTED', 'Acepta las reglas de convivencia antes de publicar.');
  const suspension = await suspensionActiva(user.id);
  if (suspension) throw forbidden(`Tu publicación en los foros está suspendida hasta el ${new Date(suspension.until).toLocaleDateString('es-CR')}.`);
  // El límite se cuenta en la base de datos: vale igual con varias instancias del servidor.
  if (nuevo && await ForumPost.count({ where: { authorId: user.id, createdAt: { [Op.gt]: new Date(Date.now() - 60000) } } }) >= POR_MINUTO) {
    throw new AppError(429, 'RATE_LIMITED', `Puedes publicar hasta ${POR_MINUTO} mensajes por minuto. Espera un momento.`);
  }
  const senales = [];
  for (const texto of textos) {
    const revision = revisarTexto(texto);
    if (revision.bloqueo) throw invalid(revision.bloqueo.message, { code: revision.bloqueo.code });
    senales.push(...revision.senales);
  }
  return senales;
}

function lugarSala(sala, curso) {
  const nombre = { teachers: 'Sala de docentes', students: 'Sala de estudiantes', learners: 'Sala del catálogo' }[sala.audience];
  return `${nombre} · ${curso ? curso.title : 'Institución'}`;
}

async function lugarDeSala(sala) {
  const curso = sala.courseId ? await Course.findByPk(sala.courseId, { attributes: ['title'] }) : null;
  return lugarSala(sala, curso);
}

// Las señales graves solo marcan para revisión humana; nunca ocultan ni sancionan por sí solas.
async function marcar(sala, post, senales, transaction) {
  if (!senales.length) return null;
  const lugar = await lugarDeSala(sala);
  const unicas = [...new Map(senales.map((senal) => [senal.category, senal])).values()];
  for (const senal of unicas) {
    await createAlert({ institutionId: sala.institutionId, source: 'automatic', category: senal.category, targetType: 'forum_post', targetId: post.id, placeLabel: lugar, transaction });
  }
  return unicas.some((senal) => senal.category === 'self_harm') ? APOYO.message : null;
}

// Salas a las que pertenece la persona.
export async function listRooms(user) {
  const audiencia = audienciaDe(user);
  if (audiencia === 'learners') {
    const ids = await institucionesDelAprendiz(user);
    const instituciones = await Institution.findAll({ where: { id: ids }, attributes: ['id', 'name'], order: [['name', 'ASC']] });
    const matriculas = await Enrollment.findAll({ where: { studentId: user.id, status: 'active', source: 'catalog' }, attributes: ['courseId'] });
    const cursos = await Course.findAll({ where: { id: matriculas.map((fila) => fila.courseId), audience: 'public', status: 'published' }, attributes: ['id', 'title'], order: [['title', 'ASC']] });
    return {
      audience: audiencia,
      rooms: [
        ...instituciones.map((inst) => ({ slug: `catalogo-${inst.id}`, title: `Sala del catálogo · ${inst.name}`, scope: 'institution', courseId: null })),
        ...cursos.map((curso) => ({ slug: `curso-${curso.id}`, title: curso.title, scope: 'course', courseId: curso.id })),
      ],
    };
  }
  const salas = [{ slug: 'institucion', title: audiencia === 'teachers' ? 'Sala de docentes' : 'Sala de estudiantes', scope: 'institution', courseId: null }];
  if (audiencia === 'students') {
    const matriculas = await Enrollment.findAll({ where: { studentId: user.id, status: 'active' }, attributes: ['courseId'] });
    const cursos = await Course.findAll({ where: { id: matriculas.map((fila) => fila.courseId), institutionId: user.institutionId, status: 'published' }, attributes: ['id', 'title'], order: [['title', 'ASC']] });
    for (const curso of cursos) salas.push({ slug: `curso-${curso.id}`, title: curso.title, scope: 'course', courseId: curso.id });
  }
  return { audience: audiencia, rooms: salas };
}

// Estado personal: reglas, suspensión, avisos sin leer y si modera.
export async function myStatus(user) {
  const audiencia = audienciaDe(user);
  const preferencia = await UserPreference.findOne({ where: { userId: user.id }, attributes: ['forumRulesAcceptedAt'] });
  const suspension = await suspensionActiva(user.id);
  const avisos = await ForumSanction.findAll({ where: { userId: user.id, seenAt: null }, order: [['createdAt', 'DESC']] });
  return {
    rulesAccepted: Boolean(preferencia?.forumRulesAcceptedAt),
    suspendedUntil: suspension?.until ?? null,
    notices: avisos.map((fila) => ({ id: fila.id, kind: fila.kind, until: fila.until, note: fila.note, createdAt: fila.createdAt })),
    moderator: await esModerador(user, audiencia),
  };
}

export async function acceptRules(user) {
  audienciaDe(user);
  const [preferencia] = await UserPreference.findOrCreate({ where: { userId: user.id }, defaults: { userId: user.id } });
  if (!preferencia.forumRulesAcceptedAt) await preferencia.update({ forumRulesAcceptedAt: clock.now() });
  return { rulesAccepted: true };
}

export async function markNoticesSeen(user) {
  audienciaDe(user);
  await ForumSanction.update({ seenAt: clock.now() }, { where: { userId: user.id, seenAt: null } });
  return { ok: true };
}

const visible = { deletedAt: null, hiddenAt: null };

// Temas de una sala, con búsqueda en títulos y mensajes visibles.
export async function listTopics(user, slug, { q, page = 1 } = {}) {
  const sala = await salaDesdeSlug(user, slug);
  const where = { roomId: sala.id };
  const texto = String(q ?? '').trim();
  if (texto) {
    const patron = `%${texto.replace(/[\\%_]/g, (letra) => `\\${letra}`)}%`;
    const enMensajes = await ForumPost.findAll({ where: { roomId: sala.id, ...visible, body: { [likeOp]: patron } }, attributes: ['topicId'], limit: 500 });
    where[Op.or] = [{ title: { [likeOp]: patron } }, { id: [...new Set(enMensajes.map((fila) => fila.topicId))] }];
  }
  const { rows, count } = await ForumTopic.findAndCountAll({
    where, order: [['lastPostAt', 'DESC'], ['id', 'DESC']], limit: POR_PAGINA, offset: (Math.max(Number(page) || 1, 1) - 1) * POR_PAGINA,
    include: [{ model: User, as: 'author', attributes: ['id', 'displayName'] }],
  });
  const conteos = rows.length ? await ForumPost.findAll({
    where: { topicId: rows.map((fila) => fila.id), deletedAt: null }, attributes: ['topicId', [sequelize.fn('COUNT', sequelize.col('id')), 'total']], group: ['topicId'], raw: true,
  }) : [];
  const porTema = new Map(conteos.map((fila) => [Number(fila.topicId), Number(fila.total)]));
  return {
    room: { slug: slugDe(sala), audience: sala.audience, courseId: sala.courseId },
    total: count, page: Math.max(Number(page) || 1, 1), pageSize: POR_PAGINA,
    topics: rows.map((fila) => ({ id: fila.id, title: fila.title, author: fila.author?.displayName ?? '', posts: porTema.get(fila.id) ?? 0, lastPostAt: fila.lastPostAt, createdAt: fila.createdAt })),
  };
}

export async function createTopic(user, slug, { title, body }) {
  const sala = await salaDesdeSlug(user, slug);
  const senales = await exigirPublicar(user, [title, body]);
  let apoyo = null;
  const tema = await sequelize.transaction(async (transaction) => {
    const ahora = clock.now();
    const fila = await ForumTopic.create({ roomId: sala.id, authorId: user.id, title: title.trim(), lastPostAt: ahora }, { transaction });
    const post = await ForumPost.create({ topicId: fila.id, roomId: sala.id, authorId: user.id, body: body.trim() }, { transaction });
    apoyo = await marcar(sala, post, senales, transaction);
    return fila;
  });
  return { topicId: tema.id, support: apoyo };
}

async function cargarTema(user, topicId) {
  const tema = topicId ? await ForumTopic.findByPk(topicId) : null;
  if (!tema) throw notFound('Tema no encontrado.');
  const sala = await exigirSala(user, tema.roomId);
  return { tema, sala };
}

function postDto(post, user, { reacciones, mias, moderador }) {
  const oculto = Boolean(post.hiddenAt);
  const borrado = Boolean(post.deletedAt);
  return {
    id: post.id,
    author: post.author?.displayName ?? '',
    mine: post.authorId === user.id,
    body: oculto || borrado ? null : post.body,
    hidden: oculto,
    deleted: borrado,
    edited: Boolean(post.editedAt),
    createdAt: post.createdAt,
    reactions: reacciones.get(post.id) ?? 0,
    reactedByMe: mias.has(post.id),
    canModerate: moderador && !oculto && !borrado && post.authorId !== user.id,
  };
}

export async function getTopic(user, topicId) {
  const { tema, sala } = await cargarTema(user, topicId);
  const posts = await ForumPost.findAll({ where: { topicId: tema.id }, order: [['id', 'ASC']], include: [{ model: User, as: 'author', attributes: ['id', 'displayName'] }] });
  const ids = posts.map((fila) => fila.id);
  const reacciones = ids.length ? await ForumReaction.findAll({ where: { postId: ids }, attributes: ['postId', 'userId'] }) : [];
  const conteo = new Map();
  const mias = new Set();
  for (const fila of reacciones) {
    conteo.set(fila.postId, (conteo.get(fila.postId) ?? 0) + 1);
    if (fila.userId === user.id) mias.add(fila.postId);
  }
  const moderador = await esModerador(user, sala.audience);
  return {
    id: tema.id, title: tema.title, room: { slug: slugDe(sala), audience: sala.audience, courseId: sala.courseId },
    posts: posts.map((post) => postDto(post, user, { reacciones: conteo, mias, moderador })),
  };
}

export async function reply(user, topicId, { body }) {
  const { tema, sala } = await cargarTema(user, topicId);
  const senales = await exigirPublicar(user, [body]);
  let apoyo = null;
  const post = await sequelize.transaction(async (transaction) => {
    const fila = await ForumPost.create({ topicId: tema.id, roomId: sala.id, authorId: user.id, body: body.trim() }, { transaction });
    await tema.update({ lastPostAt: clock.now() }, { transaction });
    apoyo = await marcar(sala, fila, senales, transaction);
    return fila;
  });
  return { postId: post.id, support: apoyo };
}

async function cargarPost(user, postId) {
  const post = postId ? await ForumPost.findByPk(postId) : null;
  if (!post) throw notFound('Mensaje no encontrado.');
  const sala = await exigirSala(user, post.roomId);
  return { post, sala };
}

export async function editPost(user, postId, { body }) {
  const { post, sala } = await cargarPost(user, postId);
  if (post.authorId !== user.id) throw forbidden('Solo puedes editar tus mensajes.');
  if (post.deletedAt || post.hiddenAt) throw conflict('POST_LOCKED', 'Este mensaje ya no se puede editar.');
  const senales = await exigirPublicar(user, [body], { nuevo: false });
  let apoyo = null;
  await sequelize.transaction(async (transaction) => {
    await post.update({ body: body.trim(), editedAt: clock.now() }, { transaction });
    apoyo = await marcar(sala, post, senales, transaction);
  });
  return { postId: post.id, support: apoyo };
}

// Borrado propio: el texto deja de mostrarse; si hay una alerta abierta, se conserva para la revisión.
export async function deletePost(user, postId) {
  const { post } = await cargarPost(user, postId);
  if (post.authorId !== user.id) throw forbidden('Solo puedes borrar tus mensajes.');
  if (!post.deletedAt) await post.update({ deletedAt: clock.now() });
  return { deleted: true };
}

export async function toggleReaction(user, postId) {
  const { post } = await cargarPost(user, postId);
  if (post.deletedAt || post.hiddenAt) throw conflict('POST_LOCKED', 'No puedes reaccionar a este mensaje.');
  const existente = await ForumReaction.findOne({ where: { postId: post.id, userId: user.id } });
  if (existente) await existente.destroy();
  else await ForumReaction.findOrCreate({ where: { postId: post.id, userId: user.id } });
  return { reacted: !existente, reactions: await ForumReaction.count({ where: { postId: post.id } }) };
}

// «Reportar» crea una alerta para la dirección con categoría, fecha y sala (sin contenido en la bandeja).
export async function reportPost(user, postId, { category, reason }) {
  const { post, sala } = await cargarPost(user, postId);
  if (post.authorId === user.id) throw invalid('No puedes reportar tu propio mensaje.');
  const alerta = await createAlert({
    institutionId: sala.institutionId, source: 'report', category, targetType: 'forum_post', targetId: post.id,
    placeLabel: await lugarDeSala(sala), reporterId: user.id, reportReason: String(reason || '').trim().slice(0, 500) || null,
  });
  return { reported: true, alertId: alerta.id };
}

// Moderación dentro del propio grupo: oculta mientras la dirección revisa. No da acceso a identidades protegidas.
export async function hidePost(user, postId, { category, reason }) {
  const { post, sala } = await cargarPost(user, postId);
  if (!await esModerador(user, sala.audience)) throw forbidden('Solo quienes moderan esta sala pueden ocultar mensajes.');
  if (post.authorId === user.id) throw invalid('No puedes moderar tu propio mensaje.');
  if (post.hiddenAt) return { hidden: true };
  await sequelize.transaction(async (transaction) => {
    await post.update({ hiddenAt: clock.now(), hiddenBy: user.id }, { transaction });
    await createAlert({
      institutionId: sala.institutionId, source: 'moderation', category, targetType: 'forum_post', targetId: post.id,
      placeLabel: await lugarDeSala(sala), reporterId: user.id, reportReason: String(reason || '').trim().slice(0, 500) || null, transaction,
    });
    await recordAudit({ actor: user, action: 'forum_post.hidden', resourceType: 'forum_post', resourceId: post.id, metadata: { category }, transaction });
  });
  return { hidden: true };
}

// Moderadores designados por la dirección (estudiantes en la sala de estudiantes, docentes en la de docentes).
export async function listModerators(user) {
  if (user.role !== 'institution_admin') throw forbidden();
  const filas = await ForumModerator.findAll({ where: { institutionId: user.institutionId }, include: [{ model: User, as: 'user', attributes: ['id', 'displayName', 'email', 'role'] }], order: [['audience', 'ASC'], ['id', 'ASC']] });
  return { moderators: filas.map((fila) => ({ id: fila.id, audience: fila.audience, userId: fila.userId, displayName: fila.user?.displayName ?? '', email: fila.user?.email ?? '' })) };
}

export async function designateModerator(user, { email }) {
  if (user.role !== 'institution_admin') throw forbidden();
  const persona = await User.findOne({ where: { email: String(email).trim().toLowerCase(), institutionId: user.institutionId, status: 'active' } });
  const audiencia = persona ? AUDIENCIA[persona.role] : null;
  if (!audiencia) throw invalid('Elige a un estudiante o docente activo de tu institución.');
  const [fila] = await ForumModerator.findOrCreate({ where: { userId: persona.id, audience: audiencia }, defaults: { institutionId: user.institutionId, designatedBy: user.id } });
  await recordAudit({ actor: user, action: 'forum_moderator.designated', resourceType: 'user', resourceId: persona.id, metadata: { audience: audiencia } });
  return { id: fila.id, audience: audiencia, userId: persona.id, displayName: persona.displayName, email: persona.email };
}

export async function removeModerator(user, moderatorId) {
  if (user.role !== 'institution_admin') throw forbidden();
  const fila = moderatorId ? await ForumModerator.findByPk(moderatorId) : null;
  if (!fila || fila.institutionId !== user.institutionId) throw notFound('Moderador no encontrado.');
  await fila.destroy();
  await recordAudit({ actor: user, action: 'forum_moderator.removed', resourceType: 'user', resourceId: fila.userId, metadata: { audience: fila.audience } });
  return { removed: true };
}
