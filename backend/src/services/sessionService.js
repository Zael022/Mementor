import { Op } from 'sequelize';
import { ClassChatMessage, ClassGuest, ClassSession, SessionAttendance, Enrollment, Topic, User } from '../models/index.js';
import { enqueueNotification } from './notificationService.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { INCLUIR_AULA, exigirAulaDelCurso, ubicacionDto } from './campusService.js';
import { exigirVideoPropio, tokenDeSala } from './videoService.js';

export const OPEN_BEFORE_MINUTES = 15;

// Calcula en qué momento está la clase respecto a la hora actual.
export function sessionState(session, now = new Date()) {
  if (session.status === 'cancelled') return 'cancelled';
  const start = new Date(session.startsAt).getTime();
  const end = start + session.durationMinutes * 60000;
  if (now.getTime() > end) return 'ended';
  if (now.getTime() >= start) return 'live';
  return 'upcoming';
}

// Indica si ya se puede entrar al enlace (desde 15 minutos antes hasta el final). Las presenciales no tienen enlace.
export function isOpen(session, now = new Date()) {
  if (session.modality === 'in_person') return false;
  const start = new Date(session.startsAt).getTime();
  const end = start + session.durationMinutes * 60000;
  return session.status === 'scheduled' && now.getTime() >= start - OPEN_BEFORE_MINUTES * 60000 && now.getTime() <= end;
}

// Arma la respuesta; el enlace de la reunión solo lo ve quien gestiona el curso.
export function sessionDto(session, { canEdit, attended, attendanceCount, chatPending, guestCount } = {}) {
  return {
    id: session.id,
    courseId: session.courseId,
    topicId: session.topicId,
    title: session.title,
    description: session.description,
    startsAt: session.startsAt,
    durationMinutes: session.durationMinutes,
    status: session.status,
    state: sessionState(session),
    canJoin: isOpen(session),
    recordingUrl: session.recordingUrl,
    // Parte E: modalidad y lugar (aula, edificio y sede) para las clases presenciales o híbridas.
    modality: session.modality ?? 'virtual',
    videoProvider: session.videoProvider ?? 'external',
    classroomId: session.classroomId ?? null,
    location: session.modality !== 'virtual' ? ubicacionDto(session.classroom) : null,
    ...(canEdit ? {
      meetingUrl: session.meetingUrl, attendanceCount: attendanceCount ?? 0,
      // Invitados por enlace y mensajes del chat que el docente aún no atiende.
      guestLinkEnabled: Boolean(session.guestLinkToken), guestCount: guestCount ?? 0, chatPending: chatPending ?? 0,
    } : { attended: Boolean(attended) }),
  };
}

export async function loadSession(user, sessionId, { write = false } = {}) {
  const session = sessionId ? await ClassSession.findByPk(sessionId, { include: [INCLUIR_AULA] }) : null;
  if (!session) throw notFound('Clase no encontrada.');
  const access = await getCourseAccess(user, session.courseId, { write });
  return { session, ...access };
}

async function assertTopic(topicId, courseId) {
  if (!topicId) return;
  if (!(await Topic.findOne({ where: { id: topicId, courseId } }))) throw invalid('El tema indicado no pertenece a este curso.');
}

// Lista las clases del curso, de la más próxima a la más antigua.
export async function listSessions(user, courseId) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  const sessions = await ClassSession.findAll({
    where: { courseId: course.id },
    include: [{ model: SessionAttendance, as: 'attendance', attributes: ['studentId'] }, INCLUIR_AULA],
    order: [['startsAt', 'ASC']],
  });
  const ids = sessions.map((session) => session.id);
  const [pendientes, invitados] = canEdit ? await Promise.all([contarPorClase(ClassChatMessage, ids, { attendedAt: null, authorRole: { [Op.ne]: 'docente' } }), contarPorClase(ClassGuest, ids)]) : [new Map(), new Map()];
  return sessions.map((session) => sessionDto(session, {
    canEdit,
    attendanceCount: session.attendance.length,
    attended: session.attendance.some((row) => row.studentId === user.id),
    chatPending: pendientes.get(Number(session.id)), guestCount: invitados.get(Number(session.id)),
  }));
}

// Cuenta filas por clase (mensajes sin atender o invitados) sin traer los textos.
async function contarPorClase(modelo, sessionIds, filtro = {}) {
  const conteo = new Map();
  if (!sessionIds.length) return conteo;
  const filas = await modelo.findAll({ where: { sessionId: sessionIds, ...filtro }, attributes: ['sessionId'], raw: true });
  for (const { sessionId } of filas) conteo.set(Number(sessionId), (conteo.get(Number(sessionId)) ?? 0) + 1);
  return conteo;
}

// Reglas de modalidad: virtual con enlace, presencial con aula (sin enlace) e híbrida con ambos.
// Con sala propia (LiveKit) no hace falta enlace: la sala la da MENTOR.
async function normalizarModalidad(final, courseId, user) {
  const modalidad = final.modality ?? 'virtual';
  const proveedor = modalidad === 'in_person' ? 'external' : (final.videoProvider ?? 'external');
  if (proveedor === 'livekit') {
    if (final.videoProviderCambia) await exigirVideoPropio(user);
    if (modalidad !== 'virtual') {
      if (!final.classroomId) throw invalid('Elige el aula de la clase presencial.');
      await exigirAulaDelCurso(final.classroomId, courseId);
    }
    return { modality: modalidad, videoProvider: 'livekit', meetingUrl: null, classroomId: modalidad === 'virtual' ? null : final.classroomId };
  }
  if (modalidad !== 'in_person' && !final.meetingUrl) throw invalid('Agrega el enlace de la clase.');
  if (modalidad !== 'virtual') {
    if (!final.classroomId) throw invalid('Elige el aula de la clase presencial.');
    await exigirAulaDelCurso(final.classroomId, courseId);
  }
  return {
    modality: modalidad,
    videoProvider: 'external',
    meetingUrl: modalidad === 'in_person' ? null : final.meetingUrl,
    classroomId: modalidad === 'virtual' ? null : final.classroomId,
  };
}

async function conAula(session) {
  await session.reload({ include: [INCLUIR_AULA] });
  return session;
}

// Programa una clase en vivo (virtual, presencial o híbrida).
export async function createSession(user, courseId, data) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  await assertTopic(data.topicId, course.id);
  const modalidad = await normalizarModalidad({ ...data, videoProviderCambia: data.videoProvider === 'livekit' }, course.id, user);
  const session = await ClassSession.create({ ...data, ...modalidad, topicId: data.topicId || null, courseId: course.id, createdBy: user.id });
  await conAula(session);
  await recordAudit({ actor: user, action: 'session.created', resourceType: 'class_session', resourceId: session.id });
  await enqueueNotification({ courseId: course.id, category: 'classes', event: 'session.scheduled', itemType: 'session', itemId: session.id, title: session.title });
  return sessionDto(session, { canEdit: true });
}

// Cambia los datos de la clase, la cancela o agrega la grabación.
export async function updateSession(user, sessionId, { notify, ...changes }) {
  const { session } = await loadSession(user, sessionId, { write: true });
  if (changes.topicId) await assertTopic(changes.topicId, session.courseId);
  const previo = { startsAt: session.startsAt.getTime(), status: session.status, recordingPublishedAt: session.recordingPublishedAt, classroomId: session.classroomId, modality: session.modality };
  if (['modality', 'meetingUrl', 'classroomId', 'videoProvider'].some((campo) => campo in changes)) {
    Object.assign(changes, await normalizarModalidad({
      modality: session.modality, meetingUrl: session.meetingUrl, classroomId: session.classroomId, videoProvider: session.videoProvider, ...changes,
      videoProviderCambia: changes.videoProvider === 'livekit' && session.videoProvider !== 'livekit',
    }, session.courseId, user));
  }
  await session.update(changes);
  await conAula(session);
  // Avisos (Parte F): reprogramación y cancelación salvo que el docente desmarque «Avisar»; la grabación siempre.
  const base = { courseId: session.courseId, itemType: 'session', itemId: session.id, title: session.title };
  if (notify !== false && session.status === 'cancelled' && previo.status !== 'cancelled') {
    await enqueueNotification({ ...base, category: 'classes', event: 'session.cancelled' });
  } else if (notify !== false && session.status === 'scheduled' && session.startsAt.getTime() !== previo.startsAt) {
    await enqueueNotification({ ...base, category: 'classes', event: 'session.rescheduled', version: String(session.startsAt.getTime()) });
  } else if (notify !== false && session.status === 'scheduled' && (session.classroomId !== previo.classroomId || session.modality !== previo.modality)) {
    // Cambio de aula o de modalidad (Parte E).
    await enqueueNotification({ ...base, category: 'classes', event: 'session.place_changed', version: `${session.modality}:${session.classroomId ?? 0}` });
  }
  if (!previo.recordingPublishedAt && session.recordingPublishedAt) {
    await enqueueNotification({ ...base, itemType: 'recording', title: `Grabación: ${session.title}`, category: 'publications', event: 'recording.published' });
  }
  const attendanceCount = await SessionAttendance.count({ where: { sessionId: session.id } });
  return sessionDto(session, { canEdit: true, attendanceCount });
}

export async function deleteSession(user, sessionId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  await session.destroy();
}

// Registra la asistencia del estudiante y le entrega el enlace de la reunión (o el token de la sala propia).
export async function joinSession(user, sessionId) {
  const { session, canEdit } = await loadSession(user, sessionId);
  const propia = session.videoProvider === 'livekit' && session.modality !== 'in_person';
  if (canEdit) {
    if (!propia) return { meetingUrl: session.meetingUrl, attendanceRecorded: false };
    // Quien gestiona entra como moderador; también aplica la ventana para no dejar salas abiertas sin fin.
    if (session.status === 'cancelled') throw conflict('SESSION_NOT_OPEN', 'Esta clase fue cancelada.');
    await exigirVideoPropio(user);
    return { ...tokenDeSala({ session, user, moderador: true }), attendanceRecorded: false };
  }
  if (!esAlumno(user)) throw forbidden();
  if (session.modality === 'in_person') throw conflict('SESSION_IN_PERSON', 'Esta clase es presencial: no tiene enlace.');
  if (!isOpen(session)) {
    throw conflict('SESSION_NOT_OPEN', session.status === 'cancelled'
      ? 'Esta clase fue cancelada.'
      : `La clase solo se puede abrir desde ${OPEN_BEFORE_MINUTES} minutos antes hasta que termina.`);
  }
  if (propia) await exigirVideoPropio(user);
  await SessionAttendance.findOrCreate({
    where: { sessionId: session.id, studentId: user.id },
    defaults: { joinedAt: new Date() },
  });
  if (propia) return { ...tokenDeSala({ session, user, moderador: false }), attendanceRecorded: true };
  return { meetingUrl: session.meetingUrl, attendanceRecorded: true };
}

// Muestra quién entró a la clase entre los estudiantes matriculados.
export async function getAttendance(user, sessionId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  const [enrollments, attendance] = await Promise.all([
    Enrollment.findAll({
      where: { courseId: session.courseId, status: 'active' },
      include: [{ model: User, as: 'student', attributes: ['id', 'displayName', 'email'] }],
      order: [[{ model: User, as: 'student' }, 'displayName', 'ASC']],
    }),
    SessionAttendance.findAll({ where: { sessionId: session.id } }),
  ]);
  const invitados = await ClassGuest.findAll({ where: { sessionId: session.id }, order: [['createdAt', 'ASC']] });
  const joined = new Map(attendance.map((row) => [row.studentId, row.joinedAt]));
  return {
    session: sessionDto(session, { canEdit: true, attendanceCount: attendance.length, guestCount: invitados.length }),
    // Personas invitadas por enlace: solo su nombre visible y cuándo entraron.
    guests: invitados.map((fila) => ({ id: fila.id, name: fila.displayName, joinedAt: fila.createdAt, removed: Boolean(fila.removedAt) })),
    students: enrollments.map((row) => ({
      id: row.student.id,
      displayName: row.student.displayName,
      email: row.student.email,
      joinedAt: joined.get(row.student.id) || null,
    })),
  };
}
