import { Op } from 'sequelize';
import {
  AttendanceRecord, ClassFeedback, ClassFeedbackAuthor, ClassSession, Lesson, SafetyAlert, SessionAttendance, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { APOYO, revisarTexto } from '../utils/communityFilter.js';
import { getCourseAccess } from './accessService.js';
import { createAlert, lugarDe } from './safetyService.js';

// Retroalimentación de clases (Parte C).
// Es anónima frente al docente: el autor se guarda aparte (ClassFeedbackAuthor) y el docente nunca lo recibe.
// Con menos de 3 respuestas el docente ve los comentarios, pero no estadísticas ni minutos agrupados.
// Nunca afecta la nota del estudiante ni evalúa al docente.

export const CATEGORIAS = ['not_understood', 'pace_fast', 'pace_slow', 'av_problems', 'more_examples', 'liked', 'other'];
const HORAS_EDICION = Number(process.env.FEEDBACK_EDIT_HOURS ?? 48);
export const MINIMO_ESTADISTICAS = 3;
const TRAMO_SEGUNDOS = 30;

const claveDe = ({ sessionId, lessonId }) => (sessionId ? `s:${sessionId}` : `l:${lessonId}`);

// Clase a la que se refiere: una clase en vivo (con o sin grabación) o una lección con video.
async function resolverObjetivo(courseId, { sessionId, lessonId }) {
  if (Boolean(sessionId) === Boolean(lessonId)) throw invalid('Elige una clase o una lección.');
  if (sessionId) {
    const sesion = await ClassSession.findOne({ where: { id: sessionId, courseId } });
    if (!sesion) throw notFound('Clase no encontrada.');
    return { sesion, leccion: null, grabada: Boolean(sesion.recordingUrl) };
  }
  const leccion = await Lesson.findOne({ where: { id: lessonId, courseId } });
  if (!leccion) throw notFound('Lección no encontrada.');
  return { sesion: null, leccion, grabada: Boolean(leccion.videoUrl) };
}

// Puede opinar quien asistió (enlace o pase de lista) o quien tiene acceso a la grabación o a la lección publicada.
async function puedeOpinar(user, { sesion, leccion }) {
  if (leccion) return leccion.status === 'published';
  if (sesion.status === 'cancelled') return false;
  if (sesion.recordingUrl) return true;
  if (new Date(sesion.startsAt) > clock.now()) return false;
  const entro = await SessionAttendance.count({ where: { sessionId: sesion.id, studentId: user.id } });
  if (entro) return true;
  return Boolean(await AttendanceRecord.count({ where: { sessionId: sesion.id, studentId: user.id, status: { [Op.in]: ['present', 'late'] } } }));
}

function limpiar(datos, { grabada }) {
  const categorias = [...new Set(datos.categories || [])].filter((item) => CATEGORIAS.includes(item));
  if (!categorias.length && !datos.rating) throw invalid('Marca al menos una opción o una valoración.');
  const comentario = String(datos.comment ?? '').trim() || null;
  const parte = String(datos.partText ?? '').trim() || null;
  for (const texto of [comentario, parte]) {
    if (!texto) continue;
    const revision = revisarTexto(texto);
    if (revision.bloqueo) throw invalid(revision.bloqueo.message, { code: revision.bloqueo.code });
  }
  return {
    rating: datos.rating ?? null,
    categories: categorias,
    // El minuto solo aplica a contenido grabado; en vivo se usa el tema o la parte.
    videoSecond: grabada && Number.isInteger(datos.videoSecond) ? datos.videoSecond : null,
    partText: parte,
    comment: comentario,
  };
}

// Señales graves en el texto: solo marcan para revisión humana de la dirección.
async function marcarSenales(retro, transaction) {
  const texto = [retro.partText, retro.comment].filter(Boolean).join(' ');
  const { senales } = revisarTexto(texto);
  if (!senales.length) return null;
  const lugar = await lugarDe('class_feedback', retro);
  for (const senal of senales) {
    await createAlert({ institutionId: retro.institutionId, source: 'automatic', category: senal.category, targetType: 'class_feedback', targetId: retro.id, placeLabel: lugar, transaction });
  }
  return senales.some((senal) => senal.category === 'self_harm') ? APOYO.message : null;
}

const propiaDto = (retro) => ({
  id: retro.id, sessionId: retro.sessionId, lessonId: retro.lessonId, rating: retro.rating, categories: retro.categories,
  videoSecond: retro.videoSecond, partText: retro.partText, comment: retro.comment, createdAt: retro.createdAt,
  editableUntil: retro.editableUntil, canEdit: new Date(retro.editableUntil) > clock.now(),
});

// Lo que el estudiante ve de su propia retroalimentación (y si aún puede darla).
export async function myFeedback(user, courseId, objetivo) {
  await getCourseAccess(user, courseId);
  const datos = await resolverObjetivo(courseId, objetivo);
  const vinculo = await ClassFeedbackAuthor.findOne({ where: { studentId: user.id, targetKey: claveDe(objetivo) } });
  const retro = vinculo ? await ClassFeedback.findByPk(vinculo.feedbackId) : null;
  return {
    feedback: retro ? propiaDto(retro) : null,
    canGive: !retro && await puedeOpinar(user, datos),
    recorded: datos.grabada,
    title: (datos.sesion ?? datos.leccion).title,
  };
}

export async function createFeedback(user, courseId, datos) {
  const { course } = await getCourseAccess(user, courseId);
  if (user.role !== 'student') throw forbidden('Solo estudiantes dan retroalimentación.');
  const objetivo = await resolverObjetivo(course.id, datos);
  if (!await puedeOpinar(user, objetivo)) throw forbidden('Puedes opinar sobre clases a las que asististe o lecciones y grabaciones disponibles.');
  const valores = limpiar(datos, objetivo);
  const targetKey = claveDe(datos);
  let apoyo = null;
  const retro = await sequelize.transaction(async (transaction) => {
    if (await ClassFeedbackAuthor.count({ where: { studentId: user.id, targetKey }, transaction })) throw conflict('FEEDBACK_EXISTS', 'Ya diste retroalimentación de esta clase. Puedes editarla.');
    const fila = await ClassFeedback.create({
      institutionId: course.institutionId, courseId: course.id, sessionId: objetivo.sesion?.id ?? null, lessonId: objetivo.leccion?.id ?? null,
      ...valores, editableUntil: new Date(clock.now().getTime() + HORAS_EDICION * 3600000),
    }, { transaction });
    await ClassFeedbackAuthor.create({ feedbackId: fila.id, studentId: user.id, targetKey }, { transaction });
    apoyo = await marcarSenales(fila, transaction);
    return fila;
  });
  return { feedback: propiaDto(retro), support: apoyo };
}

async function propia(user, feedbackId) {
  const vinculo = feedbackId ? await ClassFeedbackAuthor.findOne({ where: { feedbackId, studentId: user.id } }) : null;
  const retro = vinculo ? await ClassFeedback.findByPk(feedbackId) : null;
  if (!retro) throw notFound('Retroalimentación no encontrada.');
  if (new Date(retro.editableUntil) <= clock.now()) throw conflict('FEEDBACK_LOCKED', `Solo puedes cambiarla durante ${HORAS_EDICION} horas.`);
  return retro;
}

export async function updateFeedback(user, feedbackId, datos) {
  const retro = await propia(user, feedbackId);
  const objetivo = await resolverObjetivo(retro.courseId, { sessionId: retro.sessionId, lessonId: retro.lessonId });
  const valores = limpiar(datos, objetivo);
  let apoyo = null;
  await sequelize.transaction(async (transaction) => {
    await retro.update(valores, { transaction });
    apoyo = await marcarSenales(retro, transaction);
  });
  return { feedback: propiaDto(retro), support: apoyo };
}

// Borrar dentro del plazo. Si ya hay una alerta abierta sobre ella, se conserva para la revisión.
export async function deleteFeedback(user, feedbackId) {
  const retro = await propia(user, feedbackId);
  const alertas = await SafetyAlert.count({ where: { targetType: 'class_feedback', targetId: retro.id, status: { [Op.ne]: 'closed' } } });
  if (alertas) throw conflict('FEEDBACK_UNDER_REVIEW', 'Esta retroalimentación está en revisión y no se puede borrar por ahora.');
  await sequelize.transaction(async (transaction) => {
    await ClassFeedbackAuthor.destroy({ where: { feedbackId: retro.id }, transaction });
    await retro.destroy({ transaction });
  });
  return { deleted: true };
}

// Panel del docente: clases con retroalimentación (solo conteos).
export async function courseSummary(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (user.role !== 'teacher') throw forbidden('Solo el docente del curso ve la retroalimentación de sus clases.');
  const filas = await ClassFeedback.findAll({ where: { courseId: course.id, hiddenAt: null }, attributes: ['sessionId', 'lessonId'] });
  const grupos = new Map();
  for (const fila of filas) {
    const clave = claveDe(fila);
    grupos.set(clave, { sessionId: fila.sessionId, lessonId: fila.lessonId, responses: (grupos.get(clave)?.responses ?? 0) + 1 });
  }
  const sesiones = await ClassSession.findAll({ where: { courseId: course.id }, attributes: ['id', 'title', 'startsAt', 'recordingUrl'] });
  const lecciones = await Lesson.findAll({ where: { courseId: course.id }, attributes: ['id', 'title', 'videoUrl'] });
  const clases = [...grupos.values()].map((grupo) => {
    const sesion = grupo.sessionId ? sesiones.find((item) => item.id === grupo.sessionId) : null;
    const leccion = grupo.lessonId ? lecciones.find((item) => item.id === grupo.lessonId) : null;
    return {
      ...grupo, kind: sesion ? 'session' : 'lesson', title: (sesion ?? leccion)?.title ?? '', date: sesion?.startsAt ?? null,
    };
  });
  clases.sort((a, b) => (new Date(b.date ?? 0) - new Date(a.date ?? 0)) || a.title.localeCompare(b.title));
  return { classes: clases };
}

// Detalle de una clase para el docente: nunca incluye identidades ni fechas exactas de cada respuesta.
export async function classDetail(user, courseId, objetivo) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (user.role !== 'teacher') throw forbidden('Solo el docente del curso ve la retroalimentación de sus clases.');
  const datos = await resolverObjetivo(course.id, objetivo);
  const filas = await ClassFeedback.findAll({ where: { courseId: course.id, sessionId: objetivo.sessionId ?? null, lessonId: objetivo.lessonId ?? null, hiddenAt: null } });
  const total = filas.length;
  // Los comentarios se ordenan por texto, no por hora, para no facilitar adivinar quién escribió.
  const comentarios = filas
    .filter((fila) => fila.comment || fila.partText)
    .map((fila) => ({ id: fila.id, comment: fila.comment, partText: fila.partText, videoSecond: total >= MINIMO_ESTADISTICAS ? fila.videoSecond : null, categories: fila.categories }))
    .sort((a, b) => String(a.comment ?? a.partText).localeCompare(String(b.comment ?? b.partText)));
  let estadisticas = null;
  if (total >= MINIMO_ESTADISTICAS) {
    const valoraciones = filas.map((fila) => fila.rating).filter(Boolean);
    const conteo = Object.fromEntries(CATEGORIAS.map((categoria) => [categoria, 0]));
    for (const fila of filas) for (const categoria of fila.categories || []) conteo[categoria] = (conteo[categoria] ?? 0) + 1;
    // Línea de tiempo: tramos de 30 s donde los estudiantes marcaron que no entendieron.
    const tramos = new Map();
    for (const fila of filas) {
      if (fila.videoSecond == null) continue;
      const inicio = Math.floor(fila.videoSecond / TRAMO_SEGUNDOS) * TRAMO_SEGUNDOS;
      tramos.set(inicio, (tramos.get(inicio) ?? 0) + 1);
    }
    estadisticas = {
      averageRating: valoraciones.length ? Math.round((valoraciones.reduce((a, b) => a + b, 0) / valoraciones.length) * 10) / 10 : null,
      ratings: valoraciones.length,
      categories: conteo,
      timeline: [...tramos.entries()].sort((a, b) => a[0] - b[0]).map(([second, count]) => ({ second, count })),
    };
  }
  return {
    title: (datos.sesion ?? datos.leccion).title, recorded: datos.grabada, topicId: datos.sesion?.topicId ?? datos.leccion?.topicId ?? null,
    responses: total, minimumForStats: MINIMO_ESTADISTICAS, stats: estadisticas, comments: comentarios,
  };
}

// El docente puede reportar un comentario grave; llega a la dirección sin que el docente conozca al autor.
export async function reportFeedback(user, feedbackId, { category, reason }) {
  const retro = feedbackId ? await ClassFeedback.findByPk(feedbackId) : null;
  if (!retro) throw notFound('Retroalimentación no encontrada.');
  await getCourseAccess(user, retro.courseId, { write: true });
  if (user.role !== 'teacher') throw forbidden();
  const alerta = await createAlert({
    institutionId: retro.institutionId, source: 'report', category, targetType: 'class_feedback', targetId: retro.id,
    placeLabel: await lugarDe('class_feedback', retro), reporterId: user.id, reportReason: String(reason || '').trim().slice(0, 500) || null,
  });
  return { reported: true, alertId: alerta.id };
}

// Conservación: el vínculo con el autor se borra a los 90 días y la retroalimentación a los 12 meses.
export async function purgeFeedback({ authorDays = Number(process.env.FEEDBACK_AUTHOR_KEEP_DAYS ?? 90), keepMonths = Number(process.env.FEEDBACK_KEEP_MONTHS ?? 12) } = {}) {
  const ahora = clock.now();
  const limiteAutor = new Date(ahora.getTime() - authorDays * 86400000);
  const limiteRetro = new Date(ahora);
  limiteRetro.setMonth(limiteRetro.getMonth() - keepMonths);
  // Si hay una alerta sin cerrar, el vínculo se conserva hasta que se cierre.
  const enRevision = (await SafetyAlert.findAll({ where: { targetType: 'class_feedback', status: { [Op.ne]: 'closed' } }, attributes: ['targetId'] })).map((fila) => fila.targetId);
  const fuera = enRevision.length ? { [Op.notIn]: enRevision } : { [Op.ne]: 0 };
  const autores = await ClassFeedbackAuthor.destroy({ where: { createdAt: { [Op.lt]: limiteAutor }, feedbackId: fuera } });
  const viejas = await ClassFeedback.findAll({ where: { createdAt: { [Op.lt]: limiteRetro }, id: fuera }, attributes: ['id'] });
  const ids = viejas.map((fila) => fila.id);
  if (ids.length) {
    await ClassFeedbackAuthor.destroy({ where: { feedbackId: ids } });
    await ClassFeedback.destroy({ where: { id: ids } });
  }
  return { authorLinks: autores, feedback: ids.length };
}
