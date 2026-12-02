import * as library from '../services/libraryService.js';
import { readId } from '../utils/http.js';
import { bookSchema } from '../validators/schemas.js';
import { discardUpload } from '../services/fileStore.js';
import { invalid } from '../utils/AppError.js';

// Biblioteca virtual (Parte G).
const enviar = (res, data, status = 200) => res.status(status).json({ data });

export const list = async (req, res) => enviar(res, await library.listBooks(req.user, req.validQuery));
export const get = async (req, res) => enviar(res, await library.getBook(req.user, readId(req.params.bookId)));

// Los campos llegan en multipart: se validan después de recibir los archivos (y se descartan si no pasan).
export async function upload(req, res) {
  const resultado = bookSchema.safeParse(req.body ?? {});
  if (!resultado.success) {
    for (const lista of Object.values(req.files || {})) for (const archivo of lista) await discardUpload('library', archivo.filename).catch(() => {});
    throw invalid(resultado.error.issues[0]?.message ?? 'Datos no válidos.', { fields: resultado.error.issues.map((item) => ({ field: item.path.join('.'), message: item.message })) });
  }
  enviar(res, await library.uploadBook(req.user, resultado.data, req.files), 201);
}

export const update = async (req, res) => enviar(res, await library.updateBook(req.user, readId(req.params.bookId), req.body));
export const review = async (req, res) => enviar(res, await library.reviewBook(req.user, readId(req.params.bookId), req.body));
export const remove = async (req, res) => enviar(res, await library.deleteBook(req.user, readId(req.params.bookId)));
export const link = async (req, res) => enviar(res, await library.downloadLink(req.user, readId(req.params.bookId)));
export const progress = async (req, res) => enviar(res, await library.saveProgress(req.user, readId(req.params.bookId), req.body));
export const readings = async (req, res) => enviar(res, await library.courseReadings(req.user, readId(req.params.courseId)));
export const assign = async (req, res) => enviar(res, await library.assignReading(req.user, readId(req.params.courseId), readId(req.params.bookId)), 201);
export const unassign = async (req, res) => enviar(res, await library.unassignReading(req.user, readId(req.params.courseId), readId(req.params.bookId)));
export const beat = async (req, res) => enviar(res, await library.readingBeat(req.user, req.body));
export const myReading = async (req, res) => enviar(res, await library.myReading(req.user));

// Archivos: nunca se interpretan como página y no se guardan en cachés compartidas.
function cabeceras(res, contentType) {
  res.set({ 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, no-store' });
}
const nombreSeguro = (nombre) => String(nombre).replace(/[^\w.\- ]+/g, '_').slice(0, 150);

export async function content(req, res) {
  const archivo = await library.bookContent(req.user, readId(req.params.bookId), { contar: req.query.count !== 'false' });
  cabeceras(res, archivo.contentType);
  res.set('Content-Disposition', 'inline');
  res.send(archivo.buffer);
}

export async function cover(req, res) {
  const archivo = await library.bookCover(req.user, readId(req.params.bookId));
  cabeceras(res, archivo.contentType);
  res.set('Cache-Control', 'private, max-age=3600');
  res.send(archivo.buffer);
}

export async function file(req, res) {
  const archivo = await library.downloadByToken(req.user, req.params.token);
  cabeceras(res, archivo.contentType);
  res.set('Content-Disposition', `attachment; filename="${nombreSeguro(archivo.fileName)}"`);
  res.send(archivo.buffer);
}
