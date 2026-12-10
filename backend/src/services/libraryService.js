import path from 'node:path';
import jwt from 'jsonwebtoken';
import { Op, Sequelize } from 'sequelize';
import { isPostgres } from '../config/database.js';
import {
  Course, CourseTeacher, Enrollment, LibraryBook, LibraryCourseReading, LibraryReadingDaily, LibraryReadingProgress, User, sequelize,
} from '../models/index.js';
import { BOOK_MAX_MB, COVER_MAX_MB, bookContentType, libraryDir } from '../middlewares/upload.js';
import { AppError, conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { appTimeZone, clock, dayKey } from '../utils/clock.js';
import { matchesSignature } from '../utils/fileSignature.js';
import { jwtSecret } from '../utils/jwt.js';
import { getCourseAccess, institucionesDelAprendiz } from './accessService.js';
import { recordAudit } from './auditService.js';
import { discardUpload, persistUpload, readStored, removeStored } from './fileStore.js';
import { enqueueNotification } from './notificationService.js';

// Biblioteca virtual (Parte G, ADR 0017). Solo libros que se pueden distribuir legalmente: cada uno declara su licencia,
// autoría, fuente y quién lo subió. La administración publica; lo que sube un docente espera su revisión.
// Uso agregado por libro (lecturas y descargas). La posición de lectura solo la ve la propia persona.

export const NOMBRE_LICENCIA = {
  public_domain: 'Dominio público', cc0: 'CC0', cc_by: 'CC BY', cc_by_sa: 'CC BY-SA', cc_by_nc: 'CC BY-NC', cc_by_nc_sa: 'CC BY-NC-SA',
  cc_by_nd: 'CC BY-ND', cc_by_nc_nd: 'CC BY-NC-ND', open_textbook: 'Libro de texto abierto', institutional_own: 'Publicación de la institución',
  institutional_license: 'Licencia institucional',
};
const ENLACE_SEGUNDOS = 300;
const CON_TILDE = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const SIN_TILDE = 'aaaaaeeeeiiiiooooouuuunc';
const sinTildes = (texto) => texto.toLowerCase().split('').map((letra) => { const i = CON_TILDE.indexOf(letra); return i === -1 ? letra : SIN_TILDE[i]; }).join('');
const MAX_LATIDO = 60;
const MAX_DIA = 12 * 3600;

// Instituciones cuya biblioteca puede leer la persona: la suya o, para el aprendiz público (Parte J2b),
// las de sus cursos del catálogo (solo libros publicados, como un estudiante).
async function bibliotecas(user) {
  if (user.institutionId) return [Number(user.institutionId)];
  const ids = await institucionesDelAprendiz(user);
  if (!ids.length) throw forbidden('La biblioteca pertenece a una institución. Matricúlate en un curso del catálogo para leer la suya.');
  return ids;
}

const puedeGestionar = (user) => user.role === 'institution_admin';

function libroDto(libro, user, { lecturas = [] } = {}) {
  return {
    id: libro.id, title: libro.title, authors: libro.authors, subject: libro.subject, level: libro.level, language: libro.language,
    year: libro.year, description: libro.description, format: libro.format, sizeBytes: libro.sizeBytes,
    coverUrl: libro.coverStoredName ? `/api/v1/library/books/${libro.id}/cover` : null,
    license: libro.license, licenseName: NOMBRE_LICENCIA[libro.license], licenseNotes: libro.licenseNotes, source: libro.source,
    allowDownload: libro.allowDownload, status: libro.status, reviewNote: libro.reviewNote,
    readCount: libro.readCount, downloadCount: libro.downloadCount,
    submittedBy: libro.submitter?.displayName ?? null,
    mine: libro.submittedBy === user.id,
    courseIds: lecturas.map((fila) => fila.courseId),
    updatedAt: libro.updatedAt,
  };
}

// Qué libros ve cada rol: publicados para todos; la administración ve además pendientes y rechazados;
// cada docente ve también los suyos en revisión.
function visibles(user, estado) {
  if (puedeGestionar(user)) return estado ? { status: estado } : { status: { [Op.ne]: 'archived' } };
  if (user.role === 'teacher' && estado && estado !== 'published') return { status: estado, submittedBy: user.id };
  if (user.role === 'teacher' && !estado) return { [Op.or]: [{ status: 'published' }, { submittedBy: user.id, status: ['pending', 'rejected'] }] };
  return { status: 'published' };
}

const ORDEN = { recent: [['createdAt', 'DESC']], title: [['title', 'ASC']], popular: [['readCount', 'DESC'], ['title', 'ASC']] };

export async function listBooks(user, filtros = {}) {
  const instituciones = await bibliotecas(user);
  const where = { institutionId: { [Op.in]: instituciones }, ...visibles(user, filtros.status) };
  const condiciones = [];
  if (filtros.q) {
    // MySQL ignora tildes y mayúsculas por su intercalación; PostgreSQL no: se comparan con translate(lower(...)).
    const patron = `%${sinTildes(filtros.q).replace(/[\\%_]/g, (letra) => `\\${letra}`)}%`;
    const campos = ['title', 'authors', 'subject', 'description'];
    condiciones.push({ [Op.or]: isPostgres
      ? campos.map((campo) => Sequelize.where(Sequelize.fn('translate', Sequelize.fn('lower', Sequelize.col(`LibraryBook.${campo}`)), CON_TILDE, SIN_TILDE), { [Op.like]: patron }))
      : campos.map((campo) => ({ [campo]: { [Op.like]: patron } })) });
  }
  for (const campo of ['subject', 'level', 'language', 'format', 'license']) if (filtros[campo]) where[campo] = filtros[campo];
  if (filtros.offline) where.allowDownload = true;
  if (condiciones.length) where[Op.and] = condiciones;
  const pagina = Math.max(Number(filtros.page) || 1, 1);
  const { rows, count } = await LibraryBook.findAndCountAll({
    where, order: ORDEN[filtros.sort] ?? ORDEN.recent, limit: 24, offset: (pagina - 1) * 24, distinct: true,
    include: [{ model: User, as: 'submitter', attributes: ['displayName'] }, { model: LibraryCourseReading, as: 'readings', attributes: ['courseId'] }],
  });
  // Opciones de los filtros (solo de libros publicados de la institución).
  const publicados = await LibraryBook.findAll({ where: { institutionId: { [Op.in]: instituciones }, status: 'published' }, attributes: ['subject', 'level', 'language'], raw: true });
  const opciones = (campo) => [...new Set(publicados.map((fila) => fila[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  return {
    total: count, page: pagina, pageSize: 24,
    books: rows.map((libro) => libroDto(libro, user, { lecturas: libro.readings })),
    filters: { subjects: opciones('subject'), levels: opciones('level'), languages: opciones('language') },
    canUpload: ['institution_admin', 'teacher'].includes(user.role),
    canReview: puedeGestionar(user),
    maxMb: BOOK_MAX_MB,
  };
}

// Un libro accesible para la persona (otra institución o un libro no visible = no existe).
async function cargarLibro(user, bookId, { lectura = false } = {}) {
  const instituciones = await bibliotecas(user);
  const libro = bookId ? await LibraryBook.findByPk(bookId, { include: [{ model: User, as: 'submitter', attributes: ['displayName'] }, { model: LibraryCourseReading, as: 'readings', attributes: ['courseId'] }] }) : null;
  if (!libro || !instituciones.includes(Number(libro.institutionId))) throw notFound('Libro no encontrado.');
  const propio = libro.submittedBy === user.id;
  const visible = libro.status === 'published' || puedeGestionar(user) || (propio && libro.status !== 'archived');
  if (!visible) throw notFound('Libro no encontrado.');
  if (lectura && libro.status !== 'published' && !puedeGestionar(user) && !propio) throw notFound('Libro no encontrado.');
  return libro;
}

export async function getBook(user, bookId) {
  const libro = await cargarLibro(user, bookId);
  const progreso = await LibraryReadingProgress.findOne({ where: { userId: user.id, bookId: libro.id } });
  return { ...libroDto(libro, user, { lecturas: libro.readings }), progress: progreso ? { position: progreso.position, percent: progreso.percent != null ? Number(progreso.percent) : null, updatedAt: progreso.updatedAt } : null };
}

async function descartar(files) {
  for (const lista of Object.values(files || {})) for (const archivo of lista) await discardUpload('library', archivo.filename).catch(() => {});
}

// Subir un libro: la administración publica directo; un docente lo deja pendiente de revisión.
export async function uploadBook(user, datos, files) {
  const libroArchivo = files?.book?.[0];
  const portada = files?.cover?.[0];
  try {
    if (!user.institutionId || !['institution_admin', 'teacher'].includes(user.role)) throw forbidden('Solo la administración y los docentes suben libros.');
    if (!libroArchivo) throw invalid(`Elige el archivo del libro (PDF o EPUB, hasta ${BOOK_MAX_MB} MB).`);
    const extension = path.extname(libroArchivo.filename);
    if (!(await matchesSignature(path.join(libraryDir(), libroArchivo.filename), extension))) throw invalid('El archivo no es un PDF o EPUB válido.');
    if (portada) {
      if (portada.size > COVER_MAX_MB * 1024 * 1024) throw invalid(`La portada puede pesar hasta ${COVER_MAX_MB} MB.`);
      if (!(await matchesSignature(path.join(libraryDir(), portada.filename), path.extname(portada.filename)))) throw invalid('La portada no es una imagen PNG, JPG o WebP válida.');
    }
  } catch (error) {
    await descartar(files);
    throw error;
  }
  const publicar = puedeGestionar(user);
  try {
    await persistUpload('library', libroArchivo.filename);
    if (portada) await persistUpload('library', portada.filename);
    const libro = await LibraryBook.create({
      ...datos, institutionId: user.institutionId, format: path.extname(libroArchivo.filename).slice(1),
      fileStoredName: libroArchivo.filename, fileName: String(libroArchivo.originalname).slice(0, 255), sizeBytes: libroArchivo.size,
      coverStoredName: portada?.filename ?? null, status: publicar ? 'published' : 'pending', submittedBy: user.id,
      reviewedBy: publicar ? user.id : null, reviewedAt: publicar ? clock.now() : null,
    });
    await recordAudit({ actor: user, action: publicar ? 'library.book_published' : 'library.book_submitted', resourceType: 'library_book', resourceId: libro.id, metadata: { license: libro.license } });
    return libroDto(libro, user);
  } catch (error) {
    await descartar(files);
    throw error;
  }
}

export async function updateBook(user, bookId, cambios) {
  const libro = await cargarLibro(user, bookId);
  const propioPendiente = libro.submittedBy === user.id && ['pending', 'rejected'].includes(libro.status);
  if (!puedeGestionar(user) && !propioPendiente) throw forbidden('Solo la administración edita libros publicados.');
  // Si un docente corrige un libro rechazado, vuelve a revisión.
  await libro.update({ ...cambios, ...(!puedeGestionar(user) && libro.status === 'rejected' ? { status: 'pending', reviewNote: null } : {}) });
  await recordAudit({ actor: user, action: 'library.book_updated', resourceType: 'library_book', resourceId: libro.id });
  return libroDto(libro, user, { lecturas: libro.readings });
}

// Revisión de la administración: publicar, rechazar (con motivo) o archivar.
export async function reviewBook(user, bookId, { decision, note }) {
  if (!puedeGestionar(user)) throw forbidden('Solo la administración revisa libros.');
  const libro = await cargarLibro(user, bookId);
  if (decision === 'reject' && !note) throw invalid('Explica por qué se rechaza (por ejemplo, la licencia no permite distribuirlo).');
  const estado = { publish: 'published', reject: 'rejected', archive: 'archived' }[decision];
  await libro.update({ status: estado, reviewedBy: user.id, reviewedAt: clock.now(), reviewNote: note || null });
  await recordAudit({ actor: user, action: `library.book_${estado}`, resourceType: 'library_book', resourceId: libro.id, metadata: { note: note || null } });
  return libroDto(libro, user, { lecturas: libro.readings });
}

export async function deleteBook(user, bookId) {
  const libro = await cargarLibro(user, bookId);
  const propioPendiente = libro.submittedBy === user.id && libro.status !== 'published';
  if (!puedeGestionar(user) && !propioPendiente) throw forbidden('Solo la administración elimina libros publicados.');
  const archivos = [libro.fileStoredName, libro.coverStoredName].filter(Boolean);
  await libro.destroy();
  await recordAudit({ actor: user, action: 'library.book_deleted', resourceType: 'library_book', resourceId: libro.id });
  for (const nombre of archivos) await removeStored('library', nombre).catch(() => {});
  return { deleted: true };
}

// Contenido para el lector dentro de MENTOR. Cuenta una lectura (agregada, sin saber quién).
export async function bookContent(user, bookId, { contar = true } = {}) {
  const libro = await cargarLibro(user, bookId, { lectura: true });
  const buffer = await readStored('library', libro.fileStoredName);
  if (contar) await LibraryBook.increment('readCount', { where: { id: libro.id } });
  return { buffer, contentType: bookContentType(libro.fileStoredName), allowDownload: libro.allowDownload, fileName: libro.fileName };
}

export async function bookCover(user, bookId) {
  const libro = await cargarLibro(user, bookId);
  if (!libro.coverStoredName) throw notFound('Este libro no tiene portada.');
  return { buffer: await readStored('library', libro.coverStoredName), contentType: bookContentType(libro.coverStoredName) };
}

// Enlace firmado de corta duración para descargar o guardar sin conexión (solo si la licencia lo permite).
export async function downloadLink(user, bookId) {
  const libro = await cargarLibro(user, bookId, { lectura: true });
  if (!libro.allowDownload) throw new AppError(403, 'READ_ONLY', 'La licencia de este libro solo permite leerlo en línea.');
  const token = jwt.sign({ typ: 'book', bookId: libro.id, userId: user.id }, jwtSecret(), { expiresIn: ENLACE_SEGUNDOS, issuer: 'mentor-ai' });
  return { url: `/api/v1/library/files/${token}`, expiresInSeconds: ENLACE_SEGUNDOS, sizeBytes: libro.sizeBytes, fileName: libro.fileName };
}

// Sirve el archivo de un enlace firmado. Además del token, exige la sesión de la misma persona.
export async function downloadByToken(user, token) {
  let datos;
  try {
    datos = jwt.verify(token, jwtSecret(), { issuer: 'mentor-ai' });
  } catch {
    throw new AppError(410, 'LINK_EXPIRED', 'El enlace de descarga venció. Vuelve a pedirlo desde la biblioteca.');
  }
  if (datos.typ !== 'book' || datos.userId !== user.id) throw forbidden('Este enlace es de otra persona.');
  const libro = await cargarLibro(user, datos.bookId, { lectura: true });
  if (!libro.allowDownload) throw new AppError(403, 'READ_ONLY', 'La licencia de este libro solo permite leerlo en línea.');
  const buffer = await readStored('library', libro.fileStoredName);
  await LibraryBook.increment('downloadCount', { where: { id: libro.id } });
  return { buffer, contentType: bookContentType(libro.fileStoredName), fileName: libro.fileName };
}

// Última posición de lectura (para continuar, también lo leído sin conexión al volver la red).
export async function saveProgress(user, bookId, { position, percent, updatedAt }) {
  const libro = await cargarLibro(user, bookId, { lectura: true });
  const existente = await LibraryReadingProgress.findOne({ where: { userId: user.id, bookId: libro.id } });
  // Si llega un progreso más viejo que el guardado (sincronización tardía), no lo pisa.
  if (existente && updatedAt && new Date(updatedAt) < existente.updatedAt) return { position: existente.position, percent: Number(existente.percent), kept: true };
  if (existente) await existente.update({ position, percent: percent ?? null });
  else await LibraryReadingProgress.create({ userId: user.id, bookId: libro.id, position, percent: percent ?? null });
  return { position, percent };
}

// Lecturas del curso: el docente asigna libros publicados y se avisa a sus estudiantes (Parte F).
export async function courseReadings(user, courseId) {
  const curso = await Course.findByPk(courseId, { attributes: ['id', 'institutionId'] });
  // El aprendiz público entra por su matrícula del catálogo (getCourseAccess); el resto, por su institución.
  if (user.role === 'learner') await getCourseAccess(user, courseId);
  else {
    if (!curso || curso.institutionId !== user.institutionId) throw notFound('Curso no encontrado.');
    await exigirAccesoCurso(user, curso.id);
  }
  const filas = await LibraryCourseReading.findAll({
    where: { courseId: curso.id }, order: [['createdAt', 'ASC']],
    include: [{ model: LibraryBook, as: 'book', where: { status: 'published' }, include: [{ model: User, as: 'submitter', attributes: ['displayName'] }] }],
  });
  return filas.map((fila) => libroDto(fila.book, user, { lecturas: [{ courseId: curso.id }] }));
}

async function exigirAccesoCurso(user, courseId, { escribir = false } = {}) {
  if (user.role === 'institution_admin' || user.role === 'auditor') {
    if (escribir && user.role !== 'institution_admin') throw forbidden();
    return;
  }
  if (user.role === 'teacher' && await CourseTeacher.count({ where: { courseId, userId: user.id } })) return;
  if (!escribir && user.role === 'student' && await Enrollment.count({ where: { courseId, studentId: user.id, status: 'active' } })) return;
  throw notFound('Curso no encontrado.');
}

export async function assignReading(user, courseId, bookId) {
  const curso = await Course.findByPk(courseId, { attributes: ['id', 'institutionId', 'title'] });
  if (!curso || curso.institutionId !== user.institutionId) throw notFound('Curso no encontrado.');
  await exigirAccesoCurso(user, curso.id, { escribir: true });
  const libro = await cargarLibro(user, bookId);
  if (libro.status !== 'published') throw conflict('BOOK_NOT_PUBLISHED', 'Solo se asignan libros publicados.');
  return sequelize.transaction(async (transaction) => {
    const [fila, creada] = await LibraryCourseReading.findOrCreate({ where: { courseId: curso.id, bookId: libro.id }, defaults: { courseId: curso.id, bookId: libro.id, assignedBy: user.id }, transaction });
    if (creada) {
      await enqueueNotification({
        courseId: curso.id, category: 'publications', event: 'reading.assigned', itemType: 'library_book', itemId: libro.id,
        title: libro.title, linkPath: `/biblioteca/libros/${libro.id}/leer`, transaction,
      });
    }
    return { assigned: true, id: fila.id };
  });
}

export async function unassignReading(user, courseId, bookId) {
  const curso = await Course.findByPk(courseId, { attributes: ['id', 'institutionId'] });
  if (!curso || curso.institutionId !== user.institutionId) throw notFound('Curso no encontrado.');
  await exigirAccesoCurso(user, curso.id, { escribir: true });
  await LibraryCourseReading.destroy({ where: { courseId: curso.id, bookId } });
  return { removed: true };
}

// Tiempo de lectura activa (pedido por Rossman): solo cuenta si hubo actividad reciente (cambiar de página o desplazarse),
// con el mismo tope por latido que la Parte B. Se guarda por día y por curso (si es una lectura del curso), sin el libro.
export async function readingBeat(user, { bookId, seconds, beatId }) {
  if (user.role !== 'student') return { counted: 0 };
  const libro = await cargarLibro(user, bookId, { lectura: true });
  const lecturas = libro.readings.map((fila) => fila.courseId);
  const cursos = lecturas.length ? (await Enrollment.findAll({ where: { courseId: lecturas, studentId: user.id, status: 'active' }, attributes: ['courseId'] })).map((fila) => fila.courseId) : [];
  const courseId = cursos[0] ?? null;
  const ahora = clock.now();
  const dia = dayKey(ahora, appTimeZone());
  return sequelize.transaction(async (transaction) => {
    const clave = { studentId: user.id, scopeKey: courseId ? `c:${courseId}` : 'personal', day: dia };
    let fila = await LibraryReadingDaily.findOne({ where: clave, transaction, lock: transaction.LOCK.UPDATE });
    if (!fila) {
      try {
        fila = await LibraryReadingDaily.create({ ...clave, courseId }, { transaction });
      } catch (error) {
        if (error.name !== 'SequelizeUniqueConstraintError') throw error;
        fila = await LibraryReadingDaily.findOne({ where: clave, transaction, lock: transaction.LOCK.UPDATE });
      }
    }
    if (fila.lastBeatId === beatId) return { counted: 0, duplicate: true };
    const transcurrido = fila.lastBeatAt ? Math.floor((ahora - fila.lastBeatAt) / 1000) : MAX_LATIDO;
    const contado = Math.max(0, Math.min(seconds, MAX_LATIDO, transcurrido, MAX_DIA - fila.readingSeconds));
    await fila.update({ readingSeconds: fila.readingSeconds + contado, lastBeatAt: ahora, lastBeatId: beatId }, { transaction });
    return { counted: contado };
  });
}

// Horas de lectura de la propia persona (todas sus lecturas, también las personales).
export async function myReading(user) {
  const filas = await LibraryReadingDaily.findAll({ where: { studentId: user.id }, attributes: ['day', 'readingSeconds', 'courseId'], raw: true });
  const hoy = dayKey(clock.now(), appTimeZone());
  const hace7 = new Date(Date.parse(`${hoy}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const total = filas.reduce((suma, fila) => suma + fila.readingSeconds, 0);
  const semana = filas.filter((fila) => fila.day >= hace7).reduce((suma, fila) => suma + fila.readingSeconds, 0);
  return { totalMinutes: Math.round(total / 60), weekMinutes: Math.round(semana / 60) };
}

// Conservación: las cifras diarias de lectura se borran a los 12 meses.
export async function purgeReading({ keepMonths = 12 } = {}) {
  const limite = new Date(clock.now());
  limite.setMonth(limite.getMonth() - keepMonths);
  return LibraryReadingDaily.destroy({ where: { day: { [Op.lt]: limite.toISOString().slice(0, 10) } } });
}
