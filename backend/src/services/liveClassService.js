import { randomBytes } from 'node:crypto';
import { Op } from 'sequelize';
import { ClassChatMessage, ClassGuest, ClassSession, Course } from '../models/index.js';
import { AppError, conflict, forbidden, notFound } from '../utils/AppError.js';
import { hashToken } from '../utils/security.js';
import { esAlumno } from './accessService.js';
import { recordAudit } from './auditService.js';
import { flagActivo } from './flagService.js';
import { OPEN_BEFORE_MINUTES, isOpen, loadSession } from './sessionService.js';
import { configuracionLivekit, sacarDeSala, tokenDeInvitado } from './videoService.js';

// Clases en vivo: enlace para invitados y chat de la clase con mensajes «sin atender» para el docente.
const CIERRE_CHAT_MINUTOS = 30;
const MAX_INVITADOS = 100;
const MAX_MENSAJES = 200;
const NO_DISPONIBLE = 'Este enlace de invitado no existe o ya no está activo.';

// Quita caracteres de control (saltos de línea, tabuladores…) de los nombres visibles.
const sinControl = (texto) => [...String(texto)].map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('').replace(/\s+/g, ' ').trim();
const nuevoSecreto = (bytes) => randomBytes(bytes).toString('base64url');

// El chat se puede usar desde 15 minutos antes hasta 30 minutos después del final.
function chatAbierto(session, ahora = new Date()) {
  if (session.status !== 'scheduled') return false;
  const inicio = new Date(session.startsAt).getTime();
  const fin = inicio + (session.durationMinutes + CIERRE_CHAT_MINUTOS) * 60000;
  return ahora.getTime() >= inicio - OPEN_BEFORE_MINUTES * 60000 && ahora.getTime() <= fin;
}

function exigirSalaPropia(session) {
  if (session.videoProvider !== 'livekit' || session.modality === 'in_person') {
    throw conflict('GUESTS_NEED_ROOM', 'Los invitados por enlace solo están disponibles en clases con sala de MENTOR.');
  }
}

// --- Enlace de invitados (docente o administración del curso) ---

const enlaceDto = (session) => ({ enabled: Boolean(session.guestLinkToken), token: session.guestLinkToken ?? null });

export async function getGuestLink(user, sessionId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  return enlaceDto(session);
}

// Crea el enlace o lo renueva: el anterior deja de servir para entrar.
export async function renewGuestLink(user, sessionId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  exigirSalaPropia(session);
  if (session.status === 'cancelled') throw conflict('SESSION_NOT_OPEN', 'Esta clase fue cancelada.');
  const renovado = Boolean(session.guestLinkToken);
  await session.update({ guestLinkToken: nuevoSecreto(24) });
  await recordAudit({ actor: user, action: renovado ? 'session.guest_link_renewed' : 'session.guest_link_created', resourceType: 'class_session', resourceId: session.id });
  return enlaceDto(session);
}

// Desactiva el enlace: nadie más entra y las personas invitadas ya no pueden escribir.
export async function disableGuestLink(user, sessionId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  if (!session.guestLinkToken) return enlaceDto(session);
  await session.update({ guestLinkToken: null });
  await recordAudit({ actor: user, action: 'session.guest_link_disabled', resourceType: 'class_session', resourceId: session.id });
  return enlaceDto(session);
}

// --- Entrada de invitados (pública, por enlace) ---

async function sesionDelEnlace(token) {
  const limpio = typeof token === 'string' ? token.trim() : '';
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(limpio)) throw notFound(NO_DISPONIBLE);
  const session = await ClassSession.findOne({ where: { guestLinkToken: limpio } });
  if (!session || session.videoProvider !== 'livekit' || session.modality === 'in_person') throw notFound(NO_DISPONIBLE);
  const course = await Course.findByPk(session.courseId, { attributes: ['id', 'title', 'institutionId', 'status'] });
  if (!course || course.status === 'archived') throw notFound(NO_DISPONIBLE);
  return { session, course };
}

// Lo que ve quien abre el enlace: solo el nombre de la clase, del curso y el horario.
export async function guestInvitation(token) {
  const { session, course } = await sesionDelEnlace(token);
  const inicio = new Date(session.startsAt).getTime();
  return {
    session: { title: session.title, startsAt: session.startsAt, durationMinutes: session.durationMinutes, status: session.status },
    courseTitle: course.title,
    canJoin: isOpen(session),
    opensAt: new Date(inicio - OPEN_BEFORE_MINUTES * 60000),
  };
}

// Busca a la persona invitada por su acceso (cabecera «x-invitado»). Sin acceso válido no hay nada.
async function invitadoPorAcceso(acceso) {
  if (typeof acceso !== 'string' || acceso.length < 20 || acceso.length > 100) return null;
  return ClassGuest.findOne({ where: { accessHash: hashToken(acceso), removedAt: null } });
}

async function accesoRetirado(acceso, sessionId) {
  if (typeof acceso !== 'string' || acceso.length < 20 || acceso.length > 100) return false;
  return Boolean(await ClassGuest.findOne({ where: { accessHash: hashToken(acceso), sessionId, removedAt: { [Op.ne]: null } } }));
}

export async function joinAsGuest(token, nombre, accesoPrevio) {
  const { session, course } = await sesionDelEnlace(token);
  if (session.status === 'cancelled') throw conflict('SESSION_NOT_OPEN', 'Esta clase fue cancelada.');
  if (!isOpen(session)) throw conflict('SESSION_NOT_OPEN', `La clase solo se puede abrir desde ${OPEN_BEFORE_MINUTES} minutos antes hasta que termina.`);
  if (!configuracionLivekit() || !(await flagActivo({ institutionId: course.institutionId }, 'video_livekit'))) {
    throw new AppError(503, 'VIDEO_NOT_CONFIGURED', 'La sala de video de MENTOR no está disponible en este momento.');
  }
  // Quien fue sacado de esta clase no vuelve a entrar con el mismo acceso.
  if (await accesoRetirado(accesoPrevio, session.id)) {
    throw new AppError(403, 'GUEST_REMOVED', 'El docente te sacó de esta clase. Si fue un error, pídele que te vuelva a invitar.');
  }
  // Si el navegador ya entró antes a esta clase, vuelve con la misma identidad.
  let guest = await invitadoPorAcceso(accesoPrevio);
  let acceso = accesoPrevio;
  if (!guest || guest.sessionId !== session.id) {
    const activos = await ClassGuest.count({ where: { sessionId: session.id, removedAt: null } });
    if (activos >= MAX_INVITADOS) throw conflict('GUESTS_FULL', 'La clase llegó al máximo de personas invitadas.');
    acceso = nuevoSecreto(32);
    guest = await ClassGuest.create({ sessionId: session.id, displayName: sinControl(nombre).slice(0, 60), accessHash: hashToken(acceso) });
  }
  return { guestAccess: acceso, guest: { id: guest.id, name: guest.displayName }, ...tokenDeInvitado({ session, guest }) };
}

// Para las rutas del invitado: su acceso debe seguir vigente y el enlace de la clase activo.
export async function guestFromAccess(acceso) {
  const guest = await invitadoPorAcceso(acceso);
  if (!guest) throw new AppError(401, 'GUEST_UNAUTHENTICATED', 'Tu acceso de invitado ya no es válido. Vuelve a abrir el enlace de la clase.');
  const session = await ClassSession.findByPk(guest.sessionId);
  if (!session || !session.guestLinkToken) throw new AppError(401, 'GUEST_UNAUTHENTICATED', 'El docente desactivó el enlace de invitados de esta clase.');
  return { guest, session };
}

// --- Chat de la clase ---

function mensajeDto(fila, { staff, userId, guestId }) {
  const propio = (userId && fila.authorUserId === userId) || (guestId && fila.guestId === guestId);
  return {
    id: fila.id,
    authorName: fila.authorName,
    authorRole: fila.authorRole,
    body: fila.body,
    createdAt: fila.createdAt,
    mine: Boolean(propio),
    // Solo el personal docente ve qué falta por atender.
    ...(staff ? { pending: fila.authorRole !== 'docente' && !fila.attendedAt, attendedAt: fila.attendedAt, guestId: fila.guestId ?? null } : {}),
  };
}

async function listarMensajes(sessionId, despues, quien) {
  const desde = Number.isSafeInteger(Number(despues)) && Number(despues) > 0 ? Number(despues) : 0;
  const filas = await ClassChatMessage.findAll({
    where: { sessionId, ...(desde ? { id: { [Op.gt]: desde } } : {}) },
    order: [['id', desde ? 'ASC' : 'DESC']],
    limit: MAX_MENSAJES,
  });
  if (!desde) filas.reverse();
  return filas.map((fila) => mensajeDto(fila, quien));
}

// Participa quien gestiona el curso o un estudiante matriculado.
async function participante(user, sessionId) {
  const { session, canEdit } = await loadSession(user, sessionId);
  if (!canEdit && !esAlumno(user)) throw forbidden();
  return { session, staff: Boolean(canEdit) };
}

export async function listChat(user, sessionId, despues) {
  const { session, staff } = await participante(user, sessionId);
  return { messages: await listarMensajes(session.id, despues, { staff, userId: user.id }), open: chatAbierto(session) };
}

function exigirChatAbierto(session) {
  if (!chatAbierto(session)) throw conflict('CHAT_CLOSED', 'El chat de esta clase solo se usa durante la clase.');
}

export async function postChat(user, sessionId, body) {
  const { session, staff } = await participante(user, sessionId);
  exigirChatAbierto(session);
  const fila = await ClassChatMessage.create({
    sessionId: session.id, authorUserId: user.id, authorName: sinControl(user.displayName).slice(0, 80),
    authorRole: staff ? 'docente' : 'estudiante', body,
  });
  return mensajeDto(fila, { staff, userId: user.id });
}

export async function listGuestChat(acceso, despues) {
  const { guest, session } = await guestFromAccess(acceso);
  return { messages: await listarMensajes(session.id, despues, { staff: false, guestId: guest.id }), open: chatAbierto(session) };
}

export async function postGuestChat(acceso, body) {
  const { guest, session } = await guestFromAccess(acceso);
  exigirChatAbierto(session);
  const fila = await ClassChatMessage.create({ sessionId: session.id, guestId: guest.id, authorName: guest.displayName, authorRole: 'invitado', body });
  return mensajeDto(fila, { staff: false, guestId: guest.id });
}

// El docente marca un mensaje (o todos los de la clase) como atendido.
export async function attendChat(user, sessionId, { messageId, all }) {
  const { session } = await loadSession(user, sessionId, { write: true });
  const where = { sessionId: session.id, attendedAt: null, authorRole: { [Op.ne]: 'docente' }, ...(all ? {} : { id: messageId }) };
  const [cambiados] = await ClassChatMessage.update({ attendedAt: new Date(), attendedBy: user.id }, { where });
  if (!all && !cambiados && !(await ClassChatMessage.findOne({ where: { id: messageId, sessionId: session.id } }))) throw notFound('Mensaje no encontrado.');
  return { attended: cambiados };
}

// El docente saca a una persona invitada: pierde el chat y se la expulsa de la sala.
export async function removeGuest(user, sessionId, guestId) {
  const { session } = await loadSession(user, sessionId, { write: true });
  const guest = await ClassGuest.findOne({ where: { id: guestId, sessionId: session.id } });
  if (!guest) throw notFound('Invitado no encontrado.');
  if (!guest.removedAt) await guest.update({ removedAt: new Date() });
  const sacado = await sacarDeSala(session, `g${guest.id}`);
  await recordAudit({ actor: user, action: 'session.guest_removed', resourceType: 'class_session', resourceId: session.id, metadata: { guestId: guest.id } });
  return { removed: true, disconnected: sacado };
}

