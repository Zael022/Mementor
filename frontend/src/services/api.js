import { confirmarAccion } from './confirmacion.js';

// Error de la API con su código para mostrar mensajes útiles.
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfToken = null;
let csrfUserId = null;

const SIN_SERVICIO = 'El servicio no está disponible en este momento. Intenta de nuevo en unos minutos.';

// Una sola forma de tratar los errores HTTP, igual para peticiones normales y para el streaming del tutor.
function errorDeRespuesta(response, payload, path) {
  const error = payload?.error || {};
  // Si el JWT venció o se cerró la sesión en otro lado, la aplicación vuelve al inicio de sesión.
  // Las rutas de invitados no usan la sesión de la cuenta: su 401 no la cierra.
  if (response.status === 401 && !path.startsWith('/auth/') && !path.startsWith('/guest-')) window.dispatchEvent(new Event('mentor:sesion-vencida'));
  // Términos o privacidad renovados: la aplicación vuelve a mostrar el diálogo de aceptación.
  if (response.status === 403 && error.code === 'CONSENT_REQUIRED') {
    window.dispatchEvent(new CustomEvent('mentor:consentimiento-pendiente', { detail: error.details || [] }));
  }
  if (!error.code && response.status >= 500) return new ApiError(response.status, 'SERVICE_UNAVAILABLE', SIN_SERVICIO);
  const detail = Array.isArray(error.details) && error.details.length && error.code !== 'CONSENT_REQUIRED'
    ? ` ${error.details.map((item) => item.message).filter(Boolean).join(' ')}` : '';
  return new ApiError(response.status, error.code || 'ERROR', `${error.message || 'No se pudo completar la solicitud.'}${detail}`.trim(), error.details);
}

// Guarda el token CSRF que entrega el backend al iniciar sesión.
export function setCsrfToken(token, userId = null) {
  csrfToken = token;
  csrfUserId = token ? userId : null;
}

// Consulta la API y comunica posibles errores.
async function request(method, path, body, { signal, headers: extra } = {}, reintentado = false) {
  const usuarioInicial = csrfUserId;
  const headers = { ...extra };
  const esArchivo = body instanceof FormData;
  if (body !== undefined && !esArchivo) headers['content-type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['x-csrf-token'] = csrfToken;

  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined || esArchivo ? body : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No se pudo conectar con el servidor.');
  }
  if (response.status === 204) return { data: null };

  let payload;
  try {
    payload = await response.json();
  } catch {
    // Una página de error del proxy (HTML) o un cuerpo vacío: la API no está respondiendo.
    if (!response.ok) throw errorDeRespuesta(response, null, path);
    throw new ApiError(response.status, 'SERVICE_UNAVAILABLE', SIN_SERVICIO);
  }
  if (!response.ok && response.status === 403 && payload?.error?.code === 'CSRF_INVALID' && !reintentado) {
    // El middleware rechazó la operación antes de llegar a la ruta. Solo se repite si la cuenta sigue siendo la misma.
    try {
      const actual = await fetch('/api/v1/auth/me', { credentials: 'include', signal });
      const sesion = actual.ok ? (await actual.json())?.data : null;
      const mismaCuenta = usuarioInicial != null && String(sesion?.user?.id) === String(usuarioInicial) && String(csrfUserId) === String(usuarioInicial);
      const loginSinSesionConocida = path === '/auth/login' && usuarioInicial == null && csrfUserId == null;
      if (sesion?.csrfToken && sesion?.user?.id != null && (mismaCuenta || loginSinSesionConocida)) {
        setCsrfToken(sesion.csrfToken, sesion.user.id);
        return request(method, path, body, { signal, headers: extra }, true);
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
    throw new ApiError(403, 'CSRF_INVALID', 'No se pudo actualizar tu sesión. Recarga la página e inténtalo de nuevo.');
  }
  if (!response.ok) throw errorDeRespuesta(response, payload, path);
  return payload;
}

// Abre una respuesta en streaming (SSE sobre POST) y entrega cada evento a onEvento.
async function stream(path, body, { signal, onEvento }) {
  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}) },
      credentials: 'include',
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No se pudo conectar con el servidor.');
  }
  // Antes de abrir el flujo, los errores llegan como JSON (por ejemplo 429 o 503).
  if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream')) {
    const payload = await response.json().catch(() => null);
    if (response.ok) throw new ApiError(response.status, 'SERVICE_UNAVAILABLE', SIN_SERVICIO);
    throw errorDeRespuesta(response, payload, path);
  }
  const lector = response.body.getReader();
  const decodificador = new TextDecoder();
  let pendiente = '';
  // Al cancelar se cierra el lector de forma explícita; así ningún navegador sigue entregando trozos.
  const cancelar = () => lector.cancel().catch(() => {});
  signal?.addEventListener('abort', cancelar, { once: true });
  try {
    for (;;) {
      const { value, done } = await lector.read();
      if (signal?.aborted) throw new DOMException('La respuesta se canceló.', 'AbortError');
      if (done) break;
      pendiente = (pendiente + decodificador.decode(value, { stream: true })).replace(/\r\n/g, '\n');
      const bloques = pendiente.split('\n\n');
      pendiente = bloques.pop();
      for (const bloque of bloques) {
        const evento = bloque.match(/^event: ?(.+)$/m)?.[1];
        const datos = [...bloque.matchAll(/^data: ?(.*)$/gm)].map((linea) => linea[1]).join('\n');
        if (evento && datos) onEvento(evento, JSON.parse(datos));
      }
    }
  } finally {
    signal?.removeEventListener('abort', cancelar);
    await lector.cancel().catch(() => {});
    lector.releaseLock();
  }
}

// Descarga un archivo de la API (por ejemplo, un libro de la biblioteca) como bytes y su tipo.
async function archivo(path) {
  let response;
  try {
    response = await fetch(path.startsWith('/api/') ? path : `/api/v1${path}`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No se pudo conectar con el servidor.');
  }
  if (!response.ok) {
    let payload = null;
    try { payload = await response.json(); } catch { /* sin cuerpo JSON */ }
    throw errorDeRespuesta(response, payload, path);
  }
  return { bytes: await response.arrayBuffer(), tipo: response.headers.get('content-type') || 'application/octet-stream' };
}

export const api = {
  stream,
  archivo,
  get: (path, options) => request('GET', path, undefined, options),
  post: (path, body = {}, options) => request('POST', path, body, options),
  patch: (path, body = {}) => request('PATCH', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  // La pregunta de confirmación se puede ajustar a la acción (por ejemplo, «¿Desactivar el enlace…?»).
  delete: async (path, { pregunta = '¿Deseas eliminar o quitar este elemento?' } = {}) => {
    if (!await confirmarAccion(pregunta)) return undefined;
    return request('DELETE', path);
  },
  upload: (path, formData) => request('POST', path, formData),
};
