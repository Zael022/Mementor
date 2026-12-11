import { Op } from 'sequelize';
import { Course, Enrollment, FocusSession, LearnerGoal, Lesson, LessonProgress, PersonalNote } from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { addDays, appTimeZone, clock, dayKey } from '../utils/clock.js';
import { flagsEfectivos } from './flagService.js';

// Fase 4b: espacio personal de estudiantes y aprendices (Pomodoro, metas y apuntes).
// Todo es privado: cada consulta filtra por la persona de la sesión y nada se comparte con docentes ni con la dirección.
const ROLES = ['student', 'learner'];
export const MAX_METAS_ACTIVAS = 20;
export const MAX_APUNTES = 300;
const MAX_MINUTOS = 90;
// Una sesión abierta más allá de su plan y este margen se da por abandonada.
const MARGEN_ABANDONO_MS = 30 * 60 * 1000;

function comprobarRol(user) {
  if (!ROLES.includes(user.role)) throw forbidden('El espacio personal es para estudiantes y aprendices.');
}

// El Pomodoro se puede apagar con la flag «pomodoro»; si la flag no existe, queda disponible.
async function pomodoroActivo(user) {
  const flags = await flagsEfectivos(user);
  return flags.pomodoro !== false;
}

// Un curso solo se puede vincular si la persona está matriculada en él.
async function comprobarCurso(user, courseId) {
  if (!courseId) return null;
  const matricula = await Enrollment.findOne({ where: { courseId, studentId: user.id, status: 'active' }, attributes: ['id'] });
  if (!matricula) throw invalid('Solo puedes vincular cursos en los que estás matriculado.');
  return courseId;
}

// Instante en que empieza un día AAAA-MM-DD en la zona horaria de la aplicación.
function inicioDelDia(dia, zona = appTimeZone()) {
  const supuesto = new Date(`${dia}T00:00:00Z`);
  const enZona = new Date(supuesto.toLocaleString('en-US', { timeZone: zona }));
  const enUtc = new Date(supuesto.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(supuesto.getTime() - (enZona - enUtc));
}

// Inicio del periodo de una meta: semana desde el lunes, mes desde el día 1 o sin límite.
export function inicioDelPeriodo(periodo, ahora = clock.now()) {
  const hoy = dayKey(ahora);
  if (periodo === 'week') {
    const [anio, mes, dia] = hoy.split('-').map(Number);
    const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
    return inicioDelDia(addDays(hoy, -((semana + 6) % 7)));
  }
  if (periodo === 'month') return inicioDelDia(`${hoy.slice(0, 8)}01`);
  return null;
}

// ---------- 49: Pomodoro ----------
const sesionDto = (s) => ({
  id: s.id, courseId: s.courseId, course: s.course ? { id: s.course.id, title: s.course.title } : null, label: s.label,
  plannedMinutes: s.plannedMinutes, focusMinutes: Math.round(s.focusSeconds / 60), completed: Boolean(s.completed),
  startedAt: s.startedAt, endedAt: s.endedAt,
});

async function cerrarAbandonadas(user) {
  const abiertas = await FocusSession.findAll({ where: { userId: user.id, endedAt: null } });
  const ahora = clock.now();
  for (const sesion of abiertas) {
    const limite = new Date(sesion.startedAt).getTime() + sesion.plannedMinutes * 60000 + MARGEN_ABANDONO_MS;
    if (ahora.getTime() > limite) await sesion.update({ endedAt: new Date(limite), completed: false, focusSeconds: 0 });
  }
}

async function minutosDesde(user, desde) {
  const total = await FocusSession.sum('focusSeconds', { where: { userId: user.id, endedAt: { [Op.ne]: null }, ...(desde ? { startedAt: { [Op.gte]: desde } } : {}) } });
  return Math.round((Number(total) || 0) / 60);
}

export async function resumenEnfoque(user) {
  comprobarRol(user);
  const activo = await pomodoroActivo(user);
  if (!activo) return { enabled: false };
  await cerrarAbandonadas(user);
  const hoy = inicioDelDia(dayKey(clock.now()));
  const [abierta, recientes, minutosHoy, minutosSemana, completadasHoy] = await Promise.all([
    FocusSession.findOne({ where: { userId: user.id, endedAt: null }, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] }),
    FocusSession.findAll({ where: { userId: user.id, endedAt: { [Op.ne]: null } }, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }], order: [['startedAt', 'DESC']], limit: 10 }),
    minutosDesde(user, hoy),
    minutosDesde(user, inicioDelPeriodo('week')),
    FocusSession.count({ where: { userId: user.id, completed: true, startedAt: { [Op.gte]: hoy } } }),
  ]);
  return {
    enabled: true,
    open: abierta ? sesionDto(abierta) : null,
    today: { minutes: minutosHoy, completed: completadasHoy },
    week: { minutes: minutosSemana },
    recent: recientes.map(sesionDto),
  };
}

export async function iniciarEnfoque(user, { plannedMinutes, courseId = null, label = null }) {
  comprobarRol(user);
  if (!(await pomodoroActivo(user))) throw forbidden('El temporizador está desactivado por ahora.');
  if (!Number.isInteger(plannedMinutes) || plannedMinutes < 5 || plannedMinutes > MAX_MINUTOS) throw invalid('El bloque dura de 5 a 90 minutos.');
  await cerrarAbandonadas(user);
  if (await FocusSession.count({ where: { userId: user.id, endedAt: null } })) throw conflict('Ya tienes un bloque en curso. Termínalo antes de empezar otro.');
  const sesion = await FocusSession.create({
    userId: user.id, courseId: await comprobarCurso(user, courseId), label: label?.trim() || null, plannedMinutes, startedAt: clock.now(),
  });
  return sesionDto(sesion);
}

// El cliente informa cuánto se concentró (descuenta pausas); el servidor nunca acepta más que el tiempo real ni más que el plan.
export async function terminarEnfoque(user, sessionId, { focusSeconds, completed = false }) {
  comprobarRol(user);
  const sesion = await FocusSession.findOne({ where: { id: sessionId, userId: user.id } });
  if (!sesion) throw notFound('Sesión no encontrada.');
  if (sesion.endedAt) throw conflict('Esta sesión ya terminó.');
  const ahora = clock.now();
  const transcurrido = Math.max(0, Math.floor((ahora.getTime() - new Date(sesion.startedAt).getTime()) / 1000));
  const segundos = Math.max(0, Math.min(Number(focusSeconds) || 0, transcurrido, sesion.plannedMinutes * 60));
  // «Completo» solo si de verdad se cumplió casi todo el bloque (margen de 5 s por la red).
  const completo = Boolean(completed) && segundos >= sesion.plannedMinutes * 60 - 5;
  await sesion.update({ endedAt: ahora, focusSeconds: segundos, completed: completo });
  return sesionDto(sesion);
}

// ---------- 50: Metas ----------
async function avanceDe(user, meta) {
  if (meta.metric === 'custom') return meta.manualProgress;
  const desde = inicioDelPeriodo(meta.period);
  if (meta.metric === 'focus_minutes') {
    const where = { userId: user.id, endedAt: { [Op.ne]: null }, ...(desde ? { startedAt: { [Op.gte]: desde } } : {}), ...(meta.courseId ? { courseId: meta.courseId } : {}) };
    return Math.round((Number(await FocusSession.sum('focusSeconds', { where })) || 0) / 60);
  }
  // Lecciones completadas (las registra el avance normal del curso).
  let lecciones = null;
  if (meta.courseId) lecciones = (await Lesson.findAll({ where: { courseId: meta.courseId }, attributes: ['id'], raw: true })).map((l) => l.id);
  if (lecciones && !lecciones.length) return 0;
  return LessonProgress.count({ where: { studentId: user.id, ...(desde ? { completedAt: { [Op.gte]: desde } } : {}), ...(lecciones ? { lessonId: lecciones } : {}) } });
}

async function metaDto(user, meta) {
  const progress = await avanceDe(user, meta);
  // Una meta activa que llega a su objetivo queda lograda (una sola vez).
  if (meta.status === 'active' && progress >= meta.target) await meta.update({ status: 'achieved', achievedAt: clock.now() });
  return {
    id: meta.id, title: meta.title, metric: meta.metric, period: meta.period, target: meta.target, progress: Math.min(progress, meta.target * 10),
    courseId: meta.courseId, course: meta.course ? { id: meta.course.id, title: meta.course.title } : null,
    dueOn: meta.dueOn, status: meta.status, achievedAt: meta.achievedAt, createdAt: meta.createdAt,
  };
}

export async function listarMetas(user, { incluirArchivadas = false } = {}) {
  comprobarRol(user);
  const metas = await LearnerGoal.findAll({
    where: { userId: user.id, ...(incluirArchivadas ? {} : { status: { [Op.ne]: 'archived' } }) },
    include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }],
    order: [['status', 'ASC'], ['createdAt', 'DESC']],
  });
  const salida = [];
  for (const meta of metas) salida.push(await metaDto(user, meta));
  return salida;
}

export async function crearMeta(user, datos) {
  comprobarRol(user);
  if (await LearnerGoal.count({ where: { userId: user.id, status: 'active' } }) >= MAX_METAS_ACTIVAS) throw invalid(`Puedes tener hasta ${MAX_METAS_ACTIVAS} metas activas.`);
  const meta = await LearnerGoal.create({
    userId: user.id, title: datos.title.trim(), metric: datos.metric, period: datos.metric === 'custom' ? 'total' : datos.period,
    target: datos.target, courseId: await comprobarCurso(user, datos.courseId ?? null), dueOn: datos.dueOn ?? null,
  });
  return metaDto(user, meta);
}

async function cargarMeta(user, id) {
  const meta = await LearnerGoal.findOne({ where: { id, userId: user.id }, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] });
  if (!meta) throw notFound('Meta no encontrada.');
  return meta;
}

export async function actualizarMeta(user, id, cambios) {
  comprobarRol(user);
  const meta = await cargarMeta(user, id);
  const datos = {};
  if (cambios.title !== undefined) datos.title = cambios.title.trim();
  if (cambios.target !== undefined) datos.target = cambios.target;
  if (cambios.dueOn !== undefined) datos.dueOn = cambios.dueOn;
  if (cambios.manualProgress !== undefined) {
    if (meta.metric !== 'custom') throw invalid('El avance de esta meta se calcula solo.');
    datos.manualProgress = cambios.manualProgress;
  }
  if (cambios.status !== undefined) {
    // Solo se archiva o se reactiva: el logro lo decide el avance.
    if (cambios.status === 'achieved') throw invalid('La meta se marca lograda al alcanzar su objetivo.');
    datos.status = cambios.status;
    if (cambios.status === 'active') datos.achievedAt = null;
  }
  // Si cambió el objetivo o el avance, se vuelve a evaluar si está lograda.
  if (meta.status === 'achieved' && (datos.target !== undefined || datos.manualProgress !== undefined) && !datos.status) {
    datos.status = 'active';
    datos.achievedAt = null;
  }
  await meta.update(datos);
  return metaDto(user, meta);
}

export async function borrarMeta(user, id) {
  comprobarRol(user);
  await (await cargarMeta(user, id)).destroy();
}

// ---------- 45: Apuntes ----------
const apunteDto = (n) => ({
  id: n.id, title: n.title, body: n.body, pinned: Boolean(n.pinned), courseId: n.courseId, sessionId: n.sessionId ?? null,
  course: n.course ? { id: n.course.id, title: n.course.title } : null, createdAt: n.createdAt, updatedAt: n.updatedAt,
});

export async function listarApuntes(user, { q, courseId } = {}) {
  comprobarRol(user);
  const where = { userId: user.id };
  if (courseId) where.courseId = courseId;
  const texto = typeof q === 'string' ? q.trim().slice(0, 100).toLowerCase() : '';
  const filas = await PersonalNote.findAll({
    where, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }],
    order: [['pinned', 'DESC'], ['updatedAt', 'DESC']], limit: MAX_APUNTES,
  });
  // Búsqueda en memoria: son pocos apuntes y así no depende del motor (LIKE sobre TEXT).
  const lista = texto ? filas.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(texto)) : filas;
  return lista.map(apunteDto);
}

export async function crearApunte(user, { title, body, courseId = null, pinned = false }) {
  comprobarRol(user);
  if (await PersonalNote.count({ where: { userId: user.id } }) >= MAX_APUNTES) throw invalid(`Puedes guardar hasta ${MAX_APUNTES} apuntes; borra alguno antiguo.`);
  const nota = await PersonalNote.create({ userId: user.id, title: title.trim(), body, pinned, courseId: await comprobarCurso(user, courseId) });
  return apunteDto(nota);
}

async function cargarApunte(user, id) {
  const nota = await PersonalNote.findOne({ where: { id, userId: user.id }, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] });
  if (!nota) throw notFound('Apunte no encontrado.');
  return nota;
}

export async function actualizarApunte(user, id, cambios) {
  comprobarRol(user);
  const nota = await cargarApunte(user, id);
  const datos = {};
  if (cambios.title !== undefined) datos.title = cambios.title.trim();
  if (cambios.body !== undefined) datos.body = cambios.body;
  if (cambios.pinned !== undefined) datos.pinned = cambios.pinned;
  if (cambios.courseId !== undefined) datos.courseId = await comprobarCurso(user, cambios.courseId);
  await nota.update(datos);
  await nota.reload({ include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] });
  return apunteDto(nota);
}

export async function borrarApunte(user, id) {
  comprobarRol(user);
  await (await cargarApunte(user, id)).destroy();
}

// Cursos que la persona puede vincular (sus matrículas activas).
export async function misCursos(user) {
  comprobarRol(user);
  const filas = await Enrollment.findAll({ where: { studentId: user.id, status: 'active' }, include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] });
  return filas.filter((f) => f.course).map((f) => ({ id: f.course.id, title: f.course.title })).sort((a, b) => a.title.localeCompare(b.title));
}
