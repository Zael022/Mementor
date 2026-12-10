import { AcademicPeriod, Institution, StudentGroup, StudentGroupMember, User, sequelize } from '../models/index.js';
import { conflict, invalid, notFound } from '../utils/AppError.js';
import { leerCsv } from '../utils/csv.js';
import { recordAudit } from './auditService.js';
import { flagsEfectivos } from './flagService.js';
import { limitesDeIa } from './usageService.js';
import { createInvitedUser } from './userService.js';
import { readRagConfig } from '../config/rag.js';

// Panel de institución (componente 27): periodos, grupos, importación CSV de personas y políticas.
// Todo se limita a la institución de la sesión.

// ---------- Periodos ----------
const periodoDto = (p) => ({ id: p.id, name: p.name, startsOn: p.startsOn, endsOn: p.endsOn });

export async function listarPeriodos(user) {
  const filas = await AcademicPeriod.findAll({ where: { institutionId: user.institutionId }, order: [['startsOn', 'DESC']] });
  return filas.map(periodoDto);
}

export async function crearPeriodo(user, { name, startsOn, endsOn }) {
  if (endsOn < startsOn) throw invalid('La fecha de cierre debe ser posterior a la de inicio.');
  if (await AcademicPeriod.findOne({ where: { institutionId: user.institutionId, name } })) throw conflict('PERIOD_EXISTS', 'Ya hay un periodo con ese nombre.');
  return sequelize.transaction(async (transaction) => {
    const fila = await AcademicPeriod.create({ institutionId: user.institutionId, name, startsOn, endsOn }, { transaction });
    await recordAudit({ actor: user, action: 'period.created', resourceType: 'academic_period', resourceId: fila.id, transaction });
    return periodoDto(fila);
  });
}

export async function borrarPeriodo(user, periodId) {
  const fila = await AcademicPeriod.findOne({ where: { id: periodId, institutionId: user.institutionId } });
  if (!fila) throw notFound('Periodo no encontrado.');
  await sequelize.transaction(async (transaction) => {
    // Los grupos quedan sin periodo (no se borran).
    await StudentGroup.update({ periodId: null }, { where: { periodId: fila.id }, transaction });
    await fila.destroy({ transaction });
    await recordAudit({ actor: user, action: 'period.deleted', resourceType: 'academic_period', resourceId: fila.id, transaction });
  });
}

// ---------- Grupos ----------
async function cargarGrupo(user, groupId) {
  const grupo = groupId ? await StudentGroup.findOne({ where: { id: groupId, institutionId: user.institutionId } }) : null;
  if (!grupo) throw notFound('Grupo no encontrado.');
  return grupo;
}

async function comprobarPeriodo(user, periodId) {
  if (!periodId) return null;
  if (!(await AcademicPeriod.findOne({ where: { id: periodId, institutionId: user.institutionId } }))) throw invalid('El periodo no existe en tu institución.');
  return periodId;
}

export async function listarGrupos(user) {
  const grupos = await StudentGroup.findAll({
    where: { institutionId: user.institutionId },
    include: [{ model: AcademicPeriod, as: 'period', attributes: ['id', 'name'] }],
    order: [['name', 'ASC']],
  });
  const conteos = grupos.length ? await StudentGroupMember.findAll({
    where: { groupId: grupos.map((g) => g.id) },
    attributes: ['groupId', [sequelize.fn('COUNT', sequelize.col('id')), 'total']],
    group: ['groupId'],
    raw: true,
  }) : [];
  const total = new Map(conteos.map((c) => [c.groupId, Number(c.total)]));
  return grupos.map((g) => ({ id: g.id, name: g.name, period: g.period ? { id: g.period.id, name: g.period.name } : null, members: total.get(g.id) ?? 0 }));
}

export async function crearGrupo(user, { name, periodId }) {
  const periodo = await comprobarPeriodo(user, periodId);
  if (await StudentGroup.findOne({ where: { institutionId: user.institutionId, name } })) throw conflict('GROUP_EXISTS', 'Ya hay un grupo con ese nombre.');
  return sequelize.transaction(async (transaction) => {
    const fila = await StudentGroup.create({ institutionId: user.institutionId, name, periodId: periodo }, { transaction });
    await recordAudit({ actor: user, action: 'group.created', resourceType: 'student_group', resourceId: fila.id, transaction });
    return { id: fila.id, name: fila.name, periodId: fila.periodId, members: 0 };
  });
}

export async function borrarGrupo(user, groupId) {
  const grupo = await cargarGrupo(user, groupId);
  await sequelize.transaction(async (transaction) => {
    await StudentGroupMember.destroy({ where: { groupId: grupo.id }, transaction });
    await grupo.destroy({ transaction });
    await recordAudit({ actor: user, action: 'group.deleted', resourceType: 'student_group', resourceId: grupo.id, transaction });
  });
}

export async function miembrosDelGrupo(user, groupId) {
  const grupo = await cargarGrupo(user, groupId);
  const filas = await StudentGroupMember.findAll({ where: { groupId: grupo.id }, include: [{ model: User, as: 'user', attributes: ['id', 'displayName', 'email', 'status'] }] });
  return filas.map((f) => ({ id: f.user.id, displayName: f.user.displayName, email: f.user.email, status: f.user.status }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function agregarMiembros(user, groupId, { userIds }) {
  const grupo = await cargarGrupo(user, groupId);
  const estudiantes = await User.findAll({ where: { id: userIds, institutionId: user.institutionId, role: 'student' }, attributes: ['id'] });
  if (estudiantes.length !== new Set(userIds).size) throw invalid('Solo puedes agregar estudiantes de tu institución.');
  await sequelize.transaction(async (transaction) => {
    for (const estudiante of estudiantes) {
      await StudentGroupMember.findOrCreate({ where: { groupId: grupo.id, userId: estudiante.id }, transaction });
    }
    await recordAudit({ actor: user, action: 'group.members_added', resourceType: 'student_group', resourceId: grupo.id, metadata: { count: estudiantes.length }, transaction });
  });
  return miembrosDelGrupo(user, grupo.id);
}

export async function quitarMiembro(user, groupId, userId) {
  const grupo = await cargarGrupo(user, groupId);
  await sequelize.transaction(async (transaction) => {
    const quitados = await StudentGroupMember.destroy({ where: { groupId: grupo.id, userId }, transaction });
    if (quitados) await recordAudit({ actor: user, action: 'group.member_removed', resourceType: 'student_group', resourceId: grupo.id, metadata: { userId }, transaction });
  });
  return miembrosDelGrupo(user, grupo.id);
}

// ---------- Importación CSV ----------
// Columnas: correo, nombre, rol (estudiante, docente o auditoría) y grupo opcional.
const ROLES_CSV = {
  estudiante: 'student', student: 'student', alumno: 'student',
  docente: 'teacher', teacher: 'teacher', profesor: 'teacher',
  auditoria: 'auditor', 'auditoría': 'auditor', auditor: 'auditor',
};
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENCABEZADOS = { correo: 'email', email: 'email', nombre: 'name', name: 'name', rol: 'role', role: 'role', grupo: 'group', group: 'group' };
export const MAX_IMPORTACION = 200;

function interpretar(csv) {
  const filas = leerCsv(csv, { maxFilas: MAX_IMPORTACION });
  if (filas.length < 2) throw invalid('El archivo no tiene filas. La primera fila debe ser: correo, nombre, rol, grupo.');
  const columnas = filas[0].map((titulo) => ENCABEZADOS[titulo.toLowerCase()]);
  for (const requerida of ['email', 'name', 'role']) {
    if (!columnas.includes(requerida)) throw invalid('Faltan columnas. La primera fila debe ser: correo, nombre, rol, grupo.');
  }
  if (filas.length - 1 > MAX_IMPORTACION) throw invalid(`Máximo ${MAX_IMPORTACION} personas por archivo.`);
  return filas.slice(1).map((valores, indice) => {
    const fila = { line: indice + 2 };
    columnas.forEach((clave, posicion) => { if (clave) fila[clave] = valores[posicion] ?? ''; });
    return fila;
  });
}

// Revisa sin guardar nada; con confirm=true crea las invitaciones en una sola transacción.
export async function importarPersonas(user, { csv, confirm = false }) {
  const filas = interpretar(csv);
  const grupos = new Map((await StudentGroup.findAll({ where: { institutionId: user.institutionId }, attributes: ['id', 'name'] })).map((g) => [g.name.toLowerCase(), g.id]));
  const correos = filas.map((f) => String(f.email || '').trim().toLowerCase());
  const existentes = new Set((await User.findAll({ where: { email: correos.filter(Boolean) }, attributes: ['email'] })).map((u) => u.email.toLowerCase()));
  const vistos = new Set();
  const revisadas = filas.map((fila, i) => {
    const email = correos[i];
    const name = String(fila.name || '').trim();
    const role = ROLES_CSV[String(fila.role || '').trim().toLowerCase()];
    const grupo = String(fila.group || '').trim();
    const errores = [];
    if (!CORREO.test(email) || email.length > 190) errores.push('Correo no válido.');
    else if (vistos.has(email)) errores.push('Correo repetido en el archivo.');
    else if (existentes.has(email)) errores.push('Ya existe una cuenta con ese correo.');
    if (name.length < 2 || name.length > 120) errores.push('Nombre de 2 a 120 caracteres.');
    // El nombre nunca puede abrirse como fórmula al volver a exportarlo.
    if (/^[=+\-@]/.test(name)) errores.push('El nombre no puede empezar con =, +, - o @.');
    if (!role) errores.push('Rol no válido (estudiante, docente o auditoría).');
    if (grupo && role !== 'student') errores.push('Solo los estudiantes van en un grupo.');
    if (grupo && !grupos.has(grupo.toLowerCase())) errores.push(`El grupo «${grupo}» no existe.`);
    vistos.add(email);
    return { line: fila.line, email, name, role: role ?? null, group: grupo || null, errors: errores };
  });
  const validas = revisadas.filter((f) => !f.errors.length);
  const resumen = { total: revisadas.length, valid: validas.length, invalid: revisadas.length - validas.length, rows: revisadas };
  if (!confirm) return { ...resumen, created: [] };
  if (resumen.invalid) throw invalid('Corrige las filas con errores antes de importar.', resumen.rows.filter((f) => f.errors.length).slice(0, 20));

  const creadas = await sequelize.transaction(async (transaction) => {
    const salida = [];
    for (const fila of validas) {
      const { user: nuevo, invitationToken, invitationExpiresAt } = await createInvitedUser(user, {
        institutionId: user.institutionId, email: fila.email, displayName: fila.name, role: fila.role,
      }, transaction);
      if (fila.group) await StudentGroupMember.create({ groupId: grupos.get(fila.group.toLowerCase()), userId: nuevo.id }, { transaction });
      salida.push({ id: nuevo.id, email: fila.email, displayName: fila.name, role: fila.role, invitationToken, invitationExpiresAt });
    }
    await recordAudit({ actor: user, action: 'user.bulk_imported', resourceType: 'institution', resourceId: user.institutionId, metadata: { count: salida.length }, transaction });
    return salida;
  });
  return { ...resumen, created: creadas };
}

// ---------- Políticas ----------
// Reúne lo que la institución decide (plazo de justificación) y lo que fija la plataforma (topes de IA y flags).
export async function politicas(user) {
  const institucion = await Institution.findByPk(user.institutionId);
  if (!institucion) throw notFound('Institución no encontrada.');
  return {
    justificationDays: institucion.justificationDays,
    aiDailyQuestionLimit: limitesDeIa(institucion).perInstitution,
    aiDailyQuestionLimitPerUser: limitesDeIa(institucion).perUser,
    maxDocuments: institucion.maxDocuments ?? readRagConfig().maxDocuments,
    flags: await flagsEfectivos(user),
  };
}
