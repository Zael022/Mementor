import { createHash, randomBytes } from 'node:crypto';
import { Op } from 'sequelize';
import {
  Course, CourseTeacher, Enrollment, NotificationOutbox, NotificationUnsubscribeToken, User, UserPreference,
} from '../models/index.js';
import { invalid } from '../utils/AppError.js';
import { appTimeZone, clock, dayKey } from '../utils/clock.js';
import { appUrl, isMailConfigured, sendMail } from './mailService.js';

// Avisos por correo (Parte F). Los servicios encolan eventos dentro de su misma transacción (si algo falla,
// no queda aviso de algo que no pasó) y una tarea periódica los agrupa y envía según las preferencias.

export const CATEGORIAS = ['publications', 'dates', 'grades', 'classes'];
export const FRECUENCIAS = ['immediate', 'daily', 'never'];
export const CAMPO_PREFERENCIA = { publications: 'notifyPublications', dates: 'notifyDates', grades: 'notifyGrades', classes: 'notifyClasses' };
const POR_DEFECTO = { publications: 'daily', dates: 'immediate', grades: 'immediate', classes: 'immediate' };
export const NOMBRE_CATEGORIA = { publications: 'Publicaciones', dates: 'Cambios de fechas e instrucciones', grades: 'Calificaciones', classes: 'Clases en vivo y asistencia' };
const MAX_INTENTOS = 5;
const DIAS_TOKEN = 60;

// Texto de cada evento. Las notas nunca van en el correo: solo el aviso de que hay una nueva.
const ACCION = {
  'announcement.published': 'Nuevo anuncio',
  'material.published': 'Nuevo material',
  'lesson.published': 'Nueva lección',
  'assignment.published': 'Nueva tarea',
  'assessment.published': 'Nueva evaluación',
  'quiz.published': 'Nuevo quiz',
  'recording.published': 'Grabación disponible',
  'assignment.due_changed': 'Cambió la fecha de entrega',
  'assignment.instructions_changed': 'Cambiaron las instrucciones',
  'session.scheduled': 'Nueva clase en vivo',
  'session.rescheduled': 'Clase reprogramada',
  'session.cancelled': 'Clase cancelada',
  'session.place_changed': 'Cambio de aula o modalidad',
  'grade.assignment': 'Nueva calificación',
  'grade.classwork': 'Nueva calificación',
  'attendance.reviewed': 'Se revisó tu justificación de asistencia',
  'attempt.finished_by_exits': 'Tu examen se finalizó por salidas de pestaña',
  'attempt.penalty_voided': 'Tu docente anuló una penalización',
  'assessment.exit_summary': 'Resumen de salidas de pestaña',
  'reading.assigned': 'Nueva lectura del curso',
};

// Ruta del estudiante para cada elemento (se arma la dirección completa con appUrl al enviar).
export function rutaEstudiante(itemType, itemId, courseId, { lessonId } = {}) {
  const curso = `/estudiante/cursos/${courseId}`;
  switch (itemType) {
    case 'lesson': return `/estudiante/lecciones/${itemId}`;
    case 'assignment': return `/estudiante/tareas/${itemId}`;
    case 'assessment': return `/estudiante/evaluaciones/${itemId}`;
    case 'quiz': return `${curso}/quizzes/${itemId}`;
    case 'announcement': return `${curso}?seccion=novedades`;
    case 'material': return lessonId ? `/estudiante/lecciones/${lessonId}` : `${curso}?seccion=trabajo&ver=materiales`;
    case 'classwork': return `${curso}?seccion=calificaciones`;
    default: return `${curso}?seccion=trabajo&ver=clases`;
  }
}

const hash = (texto) => createHash('sha256').update(texto).digest('hex');

// Vista de solo lectura de la cola de correo existente. Nunca expone avisos de
// otros usuarios ni de cursos a los que la persona ya no tiene acceso.
export async function listMyNotifications(user) {
  let accesos = [];
  if (user.role === 'student' || user.role === 'learner') {
    accesos = await Enrollment.findAll({ where: { studentId: user.id, status: 'active' }, attributes: ['courseId'], raw: true });
  } else if (user.role === 'teacher') {
    accesos = await CourseTeacher.findAll({ where: { userId: user.id }, attributes: ['courseId'], raw: true });
  }
  if (!accesos.length) return [];
  const cursos = await Course.findAll({ where: { id: [...new Set(accesos.map((acceso) => acceso.courseId))], status: 'published' }, attributes: ['id', 'title'], raw: true });
  if (!cursos.length) return [];
  const nombres = new Map(cursos.map((curso) => [String(curso.id), curso.title]));
  const filas = await NotificationOutbox.findAll({
    where: { userId: user.id, courseId: cursos.map((curso) => curso.id) },
    attributes: ['id', 'courseId', 'event', 'title', 'createdAt'],
    order: [['id', 'DESC']], limit: 50, raw: true,
  });
  return filas.map((fila) => ({ id: String(fila.id), titulo: ACCION[fila.event] || 'Novedad del curso', detalle: fila.title, curso: nombres.get(String(fila.courseId)), fecha: fila.createdAt }));
}

// Encola un aviso para los estudiantes matriculados (o para las personas indicadas). Devuelve cuántas filas nuevas quedaron.
// `version` distingue cambios distintos del mismo elemento (por ejemplo, la nueva fecha) para no repetir el mismo aviso.
export async function enqueueNotification({
  courseId, category, event, itemType, itemId, title, linkPath, recipients = null, version = '', staff = false, transaction,
}) {
  if (!CATEGORIAS.includes(category) || !ACCION[event]) throw new Error(`Aviso desconocido: ${category}/${event}`);
  const course = await Course.findByPk(courseId, { attributes: ['id', 'institutionId', 'status'], transaction });
  // Un curso sin publicar no tiene estudiantes que puedan ver nada todavía.
  if (!course || course.status !== 'published') return 0;
  let ids = recipients;
  if (!ids) {
    const matriculas = await Enrollment.findAll({ where: { courseId: course.id, status: 'active' }, attributes: ['studentId'], transaction });
    ids = matriculas.map((fila) => fila.studentId);
  } else if (staff) {
    // Avisos para el personal docente del curso (por ejemplo, el resumen de salidas de la Parte H).
    const docentes = await CourseTeacher.findAll({ where: { courseId: course.id, userId: ids }, attributes: ['userId'], transaction });
    ids = docentes.map((fila) => fila.userId);
  } else {
    // Solo personas realmente matriculadas en este curso.
    const validas = await Enrollment.findAll({ where: { courseId: course.id, status: 'active', studentId: ids }, attributes: ['studentId'], transaction });
    ids = validas.map((fila) => fila.studentId);
  }
  if (!ids.length) return 0;
  const ahora = clock.now();
  const filas = [...new Set(ids)].map((userId) => ({
    institutionId: course.institutionId, courseId: course.id, userId, category, event, itemType, itemId,
    title: String(title).slice(0, 200), linkPath: linkPath || rutaEstudiante(itemType, itemId, course.id),
    dedupeKey: hash(`${event}|${itemType}|${itemId}|${version}|${userId}`), status: 'pending', availableAt: ahora,
  }));
  const creadas = await NotificationOutbox.bulkCreate(filas, { ignoreDuplicates: true, transaction });
  return creadas.length;
}

// Desplazamiento (ms) de una zona horaria en un instante dado.
function desplazamiento(instante, zona) {
  const enZona = new Date(new Date(instante).toLocaleString('en-US', { timeZone: zona }));
  const enUtc = new Date(new Date(instante).toLocaleString('en-US', { timeZone: 'UTC' }));
  return enZona - enUtc;
}

// Hora de corte del resumen diario de hoy (hora local de la persona).
export function corteDiario(ahora, zona, hora = Number(process.env.NOTIFY_DIGEST_HOUR ?? 18)) {
  const [anio, mes, dia] = dayKey(ahora, zona).split('-').map(Number);
  const supuesto = Date.UTC(anio, mes - 1, dia, hora, 0, 0);
  return new Date(supuesto - desplazamiento(supuesto, zona));
}

async function crearTokenBaja(userId, category) {
  const token = randomBytes(32).toString('base64url');
  await NotificationUnsubscribeToken.create({ userId, category, tokenHash: hash(token), expiresAt: new Date(clock.now().getTime() + DIAS_TOKEN * 86400000) });
  return token;
}

const fechaCorta = (fecha, zona) => new Intl.DateTimeFormat('es-CR', { timeZone: zona, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(fecha);

// Arma asunto y cuerpo (texto simple). Las calificaciones solo dicen que hay una nueva, sin el número.
export async function componerCorreo({ persona, filas, cursos, zona, resumen = false }) {
  const base = appUrl();
  const unCurso = new Set(filas.map((fila) => fila.courseId)).size === 1;
  const curso = cursos.get(filas[0].courseId)?.title || 'tu curso';
  const primera = filas[0];
  let asunto;
  if (resumen) asunto = filas.length === 1 ? `Resumen diario de MENTOR IA: ${ACCION[primera.event]} en ${curso}` : `Resumen diario de MENTOR IA: ${filas.length} novedades`;
  else if (filas.length === 1) asunto = `[${curso}] ${ACCION[primera.event]}: ${primera.title}`;
  else asunto = `[${curso}] ${filas.length} novedades: ${ACCION[primera.event].toLowerCase()} «${primera.title}» y ${filas.length - 1} más`;

  const lineas = filas.map((fila) => {
    const enlace = `${base}${fila.linkPath}`;
    const deCurso = unCurso ? '' : ` (${cursos.get(fila.courseId)?.title || 'curso'})`;
    if (fila.category === 'grades') return `• Tienes una nueva calificación en «${fila.title}»${deCurso}. Ingresa para verla:\n  ${enlace}`;
    // El resultado y el motivo de un rechazo se ven en MENTOR, nunca en el correo.
    if (fila.event === 'attendance.reviewed') return `• Tu docente revisó tu justificación de asistencia${deCurso}. Ingresa para ver el resultado:\n  ${enlace}`;
    return `• ${ACCION[fila.event]}: ${fila.title}${deCurso} — ${fechaCorta(fila.createdAt, zona)}\n  ${enlace}`;
  });
  const categorias = [...new Set(filas.map((fila) => fila.category))];
  const bajas = [];
  for (const categoria of categorias) {
    const token = await crearTokenBaja(persona.id, categoria);
    bajas.push(`Dejar de recibir «${NOMBRE_CATEGORIA[categoria]}» con un clic: ${base}/baja-avisos?token=${token}`);
  }
  const texto = [
    `Hola, ${persona.displayName}:`,
    '',
    resumen ? 'Estas son las novedades de tus clases:' : (unCurso ? `Hay novedades en ${curso}:` : 'Hay novedades en tus clases:'),
    '',
    ...lineas,
    '',
    '—',
    'Recibes este correo porque estás matriculado en una clase de MENTOR IA.',
    `Elegir qué avisos recibes y con qué frecuencia: ${base}/configuracion#avisos`,
    ...bajas,
  ].join('\n');
  return { subject: asunto, text: texto };
}

// Procesa la cola: agrupa por persona y curso (inmediatos) o por persona (resumen diario), respeta las preferencias,
// reintenta con espera creciente y nunca falla si el correo no está configurado.
export async function processNotificationOutbox({ now = clock.now(), maxEmails = Number(process.env.NOTIFY_MAX_PER_RUN ?? 30) } = {}) {
  const ventanaMs = Number(process.env.NOTIFY_GROUP_MINUTES ?? 10) * 60000;
  const pendientes = await NotificationOutbox.findAll({ where: { status: 'pending', availableAt: { [Op.lte]: now } }, order: [['id', 'ASC']], limit: 2000 });
  const resultado = { sent: 0, skipped: 0, notConfigured: 0, failed: 0, waiting: 0 };
  if (!pendientes.length) return resultado;

  const ids = [...new Set(pendientes.map((fila) => fila.userId))];
  const [personas, preferencias] = await Promise.all([
    User.findAll({ where: { id: ids }, attributes: ['id', 'email', 'displayName', 'status', 'anonymizedAt'] }),
    UserPreference.findAll({ where: { userId: ids } }),
  ]);
  const persona = new Map(personas.map((fila) => [fila.id, fila]));
  const prefs = new Map(preferencias.map((fila) => [fila.userId, fila]));
  const cursos = new Map((await Course.findAll({ where: { id: [...new Set(pendientes.map((fila) => fila.courseId))] }, attributes: ['id', 'title', 'status'] })).map((fila) => [fila.id, fila]));

  const omitir = [];
  const grupos = new Map();
  for (const fila of pendientes) {
    const quien = persona.get(fila.userId);
    const frecuencia = prefs.get(fila.userId)?.[CAMPO_PREFERENCIA[fila.category]] || POR_DEFECTO[fila.category];
    if (!quien || quien.status !== 'active' || quien.anonymizedAt || frecuencia === 'never' || cursos.get(fila.courseId)?.status !== 'published') { omitir.push(fila.id); continue; }
    const zona = prefs.get(fila.userId)?.timeZone || appTimeZone();
    const clave = frecuencia === 'daily' ? `${fila.userId}|diario` : `${fila.userId}|${fila.courseId}`;
    const grupo = grupos.get(clave) || { persona: quien, zona, resumen: frecuencia === 'daily', filas: [] };
    grupo.filas.push(fila);
    grupos.set(clave, grupo);
  }
  if (omitir.length) {
    await NotificationOutbox.update({ status: 'skipped' }, { where: { id: omitir } });
    resultado.skipped += omitir.length;
  }

  // Qué grupos ya están listos: los inmediatos esperan la ventana de agrupación; el resumen, la hora de corte.
  const listos = [];
  for (const grupo of grupos.values()) {
    if (grupo.resumen) {
      const corte = corteDiario(now, grupo.zona);
      const incluidas = grupo.filas.filter((fila) => now >= corte && fila.createdAt < corte);
      if (incluidas.length) listos.push({ ...grupo, filas: incluidas });
      resultado.waiting += grupo.filas.length - incluidas.length;
    } else {
      const masVieja = Math.min(...grupo.filas.map((fila) => fila.createdAt.getTime()));
      if (now.getTime() - masVieja >= ventanaMs) listos.push(grupo);
      else resultado.waiting += grupo.filas.length;
    }
  }

  if (!isMailConfigured()) {
    const sinCorreo = listos.flatMap((grupo) => grupo.filas.map((fila) => fila.id));
    if (sinCorreo.length) await NotificationOutbox.update({ status: 'not_configured' }, { where: { id: sinCorreo } });
    resultado.notConfigured += sinCorreo.length;
    return resultado;
  }

  for (const grupo of listos.slice(0, Math.max(0, maxEmails))) {
    const idsGrupo = grupo.filas.map((fila) => fila.id);
    try {
      const correo = await componerCorreo({ persona: grupo.persona, filas: grupo.filas, cursos, zona: grupo.zona, resumen: grupo.resumen });
      await sendMail({ to: grupo.persona.email, ...correo });
      await NotificationOutbox.update({ status: 'sent', sentAt: clock.now(), lastError: null }, { where: { id: idsGrupo } });
      resultado.sent += 1;
    } catch (error) {
      // Espera creciente: 2, 4, 8, 16 minutos; al quinto intento queda como fallido.
      for (const fila of grupo.filas) {
        const intentos = fila.attempts + 1;
        await fila.update({
          attempts: intentos, status: intentos >= MAX_INTENTOS ? 'failed' : 'pending',
          availableAt: new Date(now.getTime() + 2 ** intentos * 60000), lastError: String(error?.code || error?.name || 'error').slice(0, 200),
        });
      }
      resultado.failed += 1;
    }
  }
  resultado.waiting += listos.slice(Math.max(0, maxEmails)).reduce((suma, grupo) => suma + grupo.filas.length, 0);
  return resultado;
}

// Baja de una categoría con el enlace del correo: un solo uso y con vencimiento.
export async function unsubscribe(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{30,100}$/.test(token)) throw invalid('El enlace de baja no es válido.');
  const fila = await NotificationUnsubscribeToken.findOne({ where: { tokenHash: hash(token) } });
  if (!fila || fila.usedAt || fila.expiresAt < clock.now()) throw invalid('El enlace de baja ya se usó o venció. Puedes cambiar tus avisos en Configuración.');
  const [preferencia] = await UserPreference.findOrCreate({ where: { userId: fila.userId }, defaults: { userId: fila.userId } });
  await preferencia.update({ [CAMPO_PREFERENCIA[fila.category]]: 'never' });
  await fila.update({ usedAt: clock.now() });
  return { category: fila.category, categoryName: NOMBRE_CATEGORIA[fila.category] };
}

// Retención: los avisos ya resueltos se borran a los 90 días y los enlaces de baja al vencer.
export async function purgeOldNotifications({ keepDays = Number(process.env.NOTIFY_KEEP_DAYS ?? 90) } = {}) {
  const limite = new Date(clock.now().getTime() - keepDays * 86400000);
  const avisos = await NotificationOutbox.destroy({ where: { status: { [Op.ne]: 'pending' }, updatedAt: { [Op.lt]: limite } } });
  const tokens = await NotificationUnsubscribeToken.destroy({ where: { expiresAt: { [Op.lt]: clock.now() } } });
  return avisos + tokens;
}
