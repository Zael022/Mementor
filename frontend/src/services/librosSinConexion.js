import { api } from './api.js';

// Libros guardados para leer sin conexión (Parte G). Los archivos van en Cache Storage, separados por persona;
// la lista y el progreso pendiente, en localStorage. Nada de esto guarda respuestas privadas de la API.
const CACHE = 'mentor-libros-v1';
const claveLista = (usuarioId) => `mentor.libros.${usuarioId}`;
const claveProgreso = (usuarioId) => `mentor.progreso.${usuarioId}`;
const urlLibro = (usuarioId, libroId) => `/__libros/${usuarioId}/${libroId}`;

function leer(clave, porDefecto) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? porDefecto; } catch { return porDefecto; }
}
function escribir(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* almacenamiento lleno o bloqueado */ }
}

// Última persona que usó MENTOR en este dispositivo: permite abrir sus libros sin conexión.
export const recordarUsuario = (usuario) => escribir('mentor.ultimoUsuario', usuario ? { id: usuario.id, displayName: usuario.displayName } : null);
export const ultimoUsuario = () => leer('mentor.ultimoUsuario', null);

export const disponibleSinConexion = () => typeof caches !== 'undefined';

export function listarDescargados(usuarioId) {
  return usuarioId ? leer(claveLista(usuarioId), []) : [];
}

export function estaDescargado(usuarioId, libroId) {
  return listarDescargados(usuarioId).some((libro) => libro.id === libroId);
}

// Guarda el libro con un enlace firmado de corta duración (solo si la licencia permite descargarlo).
export async function guardarSinConexion(usuarioId, libro) {
  if (!disponibleSinConexion()) throw new Error('Este navegador no permite guardar libros sin conexión.');
  const { data } = await api.post(`/library/books/${libro.id}/download-link`);
  const { bytes, tipo } = await api.archivo(data.url);
  const cache = await caches.open(CACHE);
  await cache.put(urlLibro(usuarioId, libro.id), new Response(bytes, { headers: { 'content-type': tipo } }));
  const lista = listarDescargados(usuarioId).filter((item) => item.id !== libro.id);
  lista.push({ id: libro.id, title: libro.title, authors: libro.authors, format: libro.format, sizeBytes: bytes.byteLength, savedAt: new Date().toISOString() });
  escribir(claveLista(usuarioId), lista);
  // Pide almacenamiento persistente para que el navegador no borre los libros por su cuenta.
  await navigator.storage?.persist?.().catch(() => false);
  return lista;
}

export async function leerDescargado(usuarioId, libroId) {
  if (!disponibleSinConexion()) return null;
  const respuesta = await (await caches.open(CACHE)).match(urlLibro(usuarioId, libroId));
  if (!respuesta) return null;
  return { bytes: await respuesta.arrayBuffer(), tipo: respuesta.headers.get('content-type') };
}

export async function borrarDescargado(usuarioId, libroId) {
  if (disponibleSinConexion()) await (await caches.open(CACHE)).delete(urlLibro(usuarioId, libroId));
  const lista = listarDescargados(usuarioId).filter((item) => item.id !== libroId);
  escribir(claveLista(usuarioId), lista);
  return lista;
}

// Espacio usado y disponible en este dispositivo (estimación del navegador).
export async function espacio() {
  const estimado = await navigator.storage?.estimate?.().catch(() => null);
  const persistente = await navigator.storage?.persisted?.().catch(() => false);
  return estimado ? { usado: estimado.usage ?? 0, cuota: estimado.quota ?? 0, persistente: Boolean(persistente) } : null;
}

// Progreso de lectura: siempre se guarda aquí; si no hay red queda pendiente y se envía al volver.
export function progresoLocal(usuarioId, libroId) {
  return leer(claveProgreso(usuarioId), {})[libroId] ?? null;
}

export async function guardarProgreso(usuarioId, libroId, { position, percent }) {
  const todos = leer(claveProgreso(usuarioId), {});
  const registro = { position: String(position), percent: percent ?? null, updatedAt: new Date().toISOString(), pendiente: true };
  todos[libroId] = registro;
  escribir(claveProgreso(usuarioId), todos);
  if (navigator.onLine) await sincronizarProgreso(usuarioId);
}

export async function sincronizarProgreso(usuarioId) {
  const todos = leer(claveProgreso(usuarioId), {});
  for (const [libroId, registro] of Object.entries(todos)) {
    if (!registro.pendiente) continue;
    try {
      await api.put(`/library/books/${libroId}/progress`, { position: registro.position, percent: registro.percent, updatedAt: registro.updatedAt });
      todos[libroId] = { ...registro, pendiente: false };
    } catch (error) {
      if (error.status === 404) delete todos[libroId];
      else break; // sin red: se intenta de nuevo al reconectar
    }
  }
  escribir(claveProgreso(usuarioId), todos);
}

export function formatoTamano(bytes) {
  if (!bytes) return '0 MB';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
