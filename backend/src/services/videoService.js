import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { flagActivo } from './flagService.js';

// Fase 6 (14): sala de video propia con LiveKit. La clave y el secreto viven solo en el servidor;
// el navegador recibe un token firmado, de corta duración y limitado a la sala de esa clase.
const MARGEN_MINUTOS = 30;
const MAX_HORAS = 6;

export function configuracionLivekit() {
  const url = process.env.LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  return url && apiKey && apiSecret && /^wss:\/\//.test(url) ? { url, apiKey, apiSecret } : null;
}

// ¿Puede esta persona programar clases con sala propia? (flag encendida y servidor configurado).
export async function videoPropioDisponible(user) {
  return Boolean(configuracionLivekit()) && (await flagActivo(user, 'video_livekit'));
}

export async function exigirVideoPropio(user) {
  if (!(await flagActivo(user, 'video_livekit'))) throw new AppError(403, 'FEATURE_DISABLED', 'La sala de video de MENTOR todavía no está activada.');
  if (!configuracionLivekit()) throw new AppError(503, 'VIDEO_NOT_CONFIGURED', 'La sala de video no está configurada en el servidor (faltan las claves de LiveKit).');
}

export const nombreSala = (session) => `mentor-clase-${session.id}`;

// Vence al terminar la clase más un margen (mínimo 10 minutos, máximo 6 horas).
function segundosDeAcceso(session, ahora) {
  const fin = new Date(session.startsAt).getTime() + (session.durationMinutes + MARGEN_MINUTOS) * 60000;
  return Math.min(MAX_HORAS * 3600, Math.max(600, Math.round((fin - ahora.getTime()) / 1000)));
}

function exigirConfiguracion() {
  const config = configuracionLivekit();
  if (!config) throw new AppError(503, 'VIDEO_NOT_CONFIGURED', 'La sala de video no está configurada en el servidor (faltan las claves de LiveKit).');
  return config;
}

const resumenClase = (session) => ({ id: session.id, courseId: session.courseId, title: session.title, startsAt: session.startsAt, durationMinutes: session.durationMinutes });

// Token de acceso de LiveKit (JWT HS256), limitado a la sala de esa clase.
export function tokenDeSala({ session, user, moderador, ahora = new Date() }) {
  const config = exigirConfiguracion();
  const segundos = segundosDeAcceso(session, ahora);
  const sala = nombreSala(session);
  const token = jwt.sign({
    // Identidad sin correo: solo el id interno y el nombre visible.
    name: user.displayName,
    video: {
      room: sala, roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: true,
      ...(moderador ? { roomAdmin: true } : {}),
    },
    metadata: JSON.stringify({ rol: moderador ? 'docente' : 'estudiante' }),
  }, config.apiSecret, { algorithm: 'HS256', issuer: config.apiKey, subject: `u${user.id}`, expiresIn: segundos, notBefore: 0, jwtid: `${sala}-u${user.id}-${ahora.getTime()}` });
  return { provider: 'livekit', serverUrl: config.url, roomName: sala, token, expiresInSeconds: segundos, session: resumenClase(session), moderator: Boolean(moderador) };
}

// Invitado por enlace: ve, escucha y escribe en el chat; no publica micrófono, cámara ni pantalla.
export function tokenDeInvitado({ session, guest, ahora = new Date() }) {
  const config = exigirConfiguracion();
  const segundos = segundosDeAcceso(session, ahora);
  const sala = nombreSala(session);
  const token = jwt.sign({
    name: guest.displayName,
    video: { room: sala, roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: true },
    metadata: JSON.stringify({ rol: 'invitado' }),
  }, config.apiSecret, { algorithm: 'HS256', issuer: config.apiKey, subject: `g${guest.id}`, expiresIn: segundos, notBefore: 0, jwtid: `${sala}-g${guest.id}-${ahora.getTime()}` });
  return { provider: 'livekit', serverUrl: config.url, roomName: sala, token, expiresInSeconds: segundos, session: resumenClase(session), moderator: false };
}

// Saca a una persona de la sala con la API del servidor de LiveKit. Si falla, se informa y no se reintenta.
export async function sacarDeSala(session, identidad, { fetchImpl = fetch } = {}) {
  const config = configuracionLivekit();
  if (!config) return false;
  const sala = nombreSala(session);
  const token = jwt.sign({ video: { room: sala, roomAdmin: true } }, config.apiSecret, { algorithm: 'HS256', issuer: config.apiKey, expiresIn: 60 });
  try {
    const respuesta = await fetchImpl(`${config.url.replace(/^wss:/, 'https:')}/twirp/livekit.RoomService/RemoveParticipant`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ room: sala, identity: identidad }), signal: AbortSignal.timeout(8000),
    });
    // 404: la persona ya no estaba en la sala.
    return respuesta.ok || respuesta.status === 404;
  } catch {
    return false;
  }
}
