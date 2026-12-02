import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

// Parte G: biblioteca virtual. El límite se baja a 1 MB para probar el tamaño sin archivos enormes.
process.env.LIBRARY_BOOK_MAX_MB = '1';
const { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } = await import('./helpers.js');
const { LibraryBook, LibraryReadingDaily, NotificationOutbox } = await import('../src/models/index.js');
const { clock } = await import('../src/utils/clock.js');

const ctx = {};
const realNow = clock.now;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const EPUB = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(22), Buffer.from([8, 0, 0, 0]), Buffer.from('mimetypeapplication/epub+zip'), Buffer.alloc(40)]);
const DATOS = { title: 'Cuentos de la selva', authors: 'Horacio Quiroga', subject: 'Literatura', level: 'Secundaria', language: 'Español', year: '1918', license: 'public_domain', source: 'Biblioteca abierta de ejemplo' };

function subir(persona, { datos = DATOS, archivo = PDF, nombre = 'libro.pdf', tipo = 'application/pdf' } = {}) {
  const peticion = persona.agent.post('/api/v1/library/books').set('x-csrf-token', persona.csrf);
  for (const [clave, valor] of Object.entries(datos)) peticion.field(clave, String(valor));
  if (archivo) peticion.attach('book', archivo, { filename: nombre, contentType: tipo });
  return peticion;
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.biblioteca@prueba.test');
  const platform = await loginAs('operador.biblioteca@prueba.test');
  ctx.a = await setupInstitution(platform, 'Biblioteca A');
  ctx.b = await setupInstitution(platform, 'Biblioteca B');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'BIB-1'));
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

test('la biblioteca empieza vacía', async () => {
  const lista = await ctx.a.student.get('/library/books');
  assert.equal(lista.status, 200);
  assert.equal(lista.body.data.total, 0);
  assert.equal(lista.body.data.canUpload, false);
});

test('sin licencia (o sin fuente) no se publica; tipo y tamaño validados; estudiantes no suben', async () => {
  const { license, ...sinLicencia } = DATOS;
  assert.ok(license);
  const r1 = await subir(ctx.a.admin, { datos: sinLicencia });
  assert.equal(r1.status, 422);
  assert.match(r1.body.error.message, /licencia/);
  const { source, ...sinFuente } = DATOS;
  assert.ok(source);
  assert.equal((await subir(ctx.a.admin, { datos: sinFuente })).status, 422);
  assert.equal((await subir(ctx.a.admin, { archivo: Buffer.from('no es un pdf') })).status, 422);
  assert.equal((await subir(ctx.a.admin, { archivo: PDF, nombre: 'libro.exe', tipo: 'application/octet-stream' })).status, 422);
  assert.equal((await subir(ctx.a.admin, { archivo: Buffer.concat([PDF, Buffer.alloc(1.2 * 1024 * 1024)]) })).status, 422);
  assert.equal((await subir(ctx.a.student)).status, 403);
  assert.equal(await LibraryBook.count(), 0);
});

test('la administración publica directo; el docente queda en revisión hasta que la administración lo aprueba', async () => {
  const publicado = await subir(ctx.a.admin);
  assert.equal(publicado.status, 201, JSON.stringify(publicado.body));
  assert.equal(publicado.body.data.status, 'published');
  ctx.bookId = publicado.body.data.id;
  const epub = await subir(ctx.a.teacher, { datos: { ...DATOS, title: 'Álgebra abierta', authors: 'Comunidad', license: 'open_textbook', subject: 'Matemática' }, archivo: EPUB, nombre: 'algebra.epub', tipo: 'application/epub+zip' });
  assert.equal(epub.status, 201, JSON.stringify(epub.body));
  assert.equal(epub.body.data.status, 'pending');
  assert.equal(epub.body.data.format, 'epub');
  ctx.epubId = epub.body.data.id;
  // El estudiante no ve lo pendiente.
  assert.equal((await ctx.a.student.get(`/library/books/${ctx.epubId}`)).status, 404);
  assert.equal((await ctx.a.teacher.post(`/library/books/${ctx.epubId}/review`, { decision: 'publish' })).status, 403);
  assert.equal((await ctx.a.admin.post(`/library/books/${ctx.epubId}/review`, { decision: 'reject' })).status, 422);
  assert.equal((await ctx.a.admin.post(`/library/books/${ctx.epubId}/review`, { decision: 'publish' })).status, 200);
  // Solo lectura en línea: licencia institucional sin descarga.
  const soloLectura = await subir(ctx.a.admin, { datos: { ...DATOS, title: 'Manual con licencia', authors: 'Equipo editorial', license: 'institutional_license', allowDownload: 'false', source: 'Editorial con convenio' } });
  ctx.readOnlyId = soloLectura.body.data.id;
  assert.equal(soloLectura.body.data.allowDownload, false);
});

test('búsqueda sin tildes, filtros y aislamiento por institución', async () => {
  const busqueda = await ctx.a.student.get('/library/books?q=algebra');
  assert.deepEqual(busqueda.body.data.books.map((libro) => libro.id), [ctx.epubId]);
  assert.equal((await ctx.a.student.get('/library/books?q=quiroga')).body.data.total, 1);
  assert.equal((await ctx.a.student.get('/library/books?format=epub')).body.data.total, 1);
  assert.equal((await ctx.a.student.get('/library/books?offline=true')).body.data.total, 2);
  assert.ok((await ctx.a.student.get('/library/books')).body.data.filters.subjects.includes('Matemática'));
  assert.equal((await ctx.b.student.get('/library/books')).body.data.total, 0);
  assert.equal((await ctx.b.student.get(`/library/books/${ctx.bookId}`)).status, 404);
  assert.equal((await ctx.b.student.get(`/library/books/${ctx.bookId}/content`)).status, 404);
});

test('leer en línea cuenta de forma agregada; «solo lectura» bloquea la descarga; los enlaces firmados vencen', async () => {
  const contenido = await ctx.a.student.agent.get(`/api/v1/library/books/${ctx.bookId}/content`);
  assert.equal(contenido.status, 200);
  assert.equal(contenido.headers['content-type'], 'application/pdf');
  assert.match(contenido.headers['cache-control'], /no-store/);
  assert.equal((await LibraryBook.findByPk(ctx.bookId)).readCount, 1);

  assert.equal((await ctx.a.student.post(`/library/books/${ctx.readOnlyId}/download-link`)).status, 403);
  const enlace = await ctx.a.student.post(`/library/books/${ctx.bookId}/download-link`);
  assert.equal(enlace.status, 200);
  const archivo = await ctx.a.student.agent.get(enlace.body.data.url);
  assert.equal(archivo.status, 200);
  assert.match(archivo.headers['content-disposition'], /attachment/);
  assert.equal((await LibraryBook.findByPk(ctx.bookId)).downloadCount, 1);
  // El enlace de otra persona no sirve.
  assert.equal((await ctx.a.teacher.agent.get(enlace.body.data.url)).status, 403);
  // Vencido (los tokens usan la hora real del sistema).
  const original = Date.now;
  Date.now = () => original() + 10 * 60 * 1000;
  try {
    assert.equal((await ctx.a.student.agent.get(enlace.body.data.url)).status, 410);
  } finally {
    Date.now = original;
  }
});

test('lecturas del curso: el docente asigna, se avisa y el estudiante las ve; progreso propio', async () => {
  assert.equal((await ctx.a.student.put(`/courses/${ctx.courseId}/readings/${ctx.bookId}`)).status, 403);
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.courseId}/readings/${ctx.bookId}`)).status, 201);
  assert.ok(await NotificationOutbox.count({ where: { event: 'reading.assigned' } }));
  const lecturas = await ctx.a.student.get(`/courses/${ctx.courseId}/readings`);
  assert.deepEqual(lecturas.body.data.map((libro) => libro.id), [ctx.bookId]);
  assert.equal((await ctx.b.student.get(`/courses/${ctx.courseId}/readings`)).status, 404);
  assert.equal((await ctx.a.student.put(`/library/books/${ctx.bookId}/progress`, { position: '12', percent: 40 })).status, 200);
  const libro = await ctx.a.student.get(`/library/books/${ctx.bookId}`);
  assert.equal(libro.body.data.progress.position, '12');
  // Un progreso más viejo (sincronizado tarde) no pisa el guardado.
  const viejo = await ctx.a.student.put(`/library/books/${ctx.bookId}/progress`, { position: '3', percent: 5, updatedAt: '2020-01-01T00:00:00.000Z' });
  assert.equal(viejo.body.data.kept, true);
  // El docente no ve la posición del estudiante.
  assert.equal((await ctx.a.teacher.get(`/library/books/${ctx.bookId}`)).body.data.progress, null);
});

test('tiempo de lectura: tope por latido, sin repetidos, va al curso y se muestra aparte en la dedicación', async () => {
  let desfase = 0;
  // Reloj congelado en un segundo exacto: el tiempo real del CI no se suma a los latidos.
  const base = Math.floor(Date.now() / 1000) * 1000;
  clock.now = () => new Date(base + desfase);
  const latir = (beatId, seconds = 60) => ctx.a.student.post('/library/reading/beat', { bookId: ctx.bookId, seconds, beatId });
  assert.equal((await latir('latido-000001')).body.data.counted, 60);
  assert.equal((await latir('latido-000001')).body.data.duplicate, true);
  desfase += 10 * 1000;
  assert.equal((await latir('latido-000002', 60)).body.data.counted, 10);
  desfase += 120 * 1000;
  assert.equal((await latir('latido-000003', 120)).body.data.counted, 60);
  clock.now = realNow;
  const fila = await LibraryReadingDaily.findOne({ where: { studentId: ctx.a.student.user.id } });
  assert.equal(fila.courseId, ctx.courseId);
  assert.equal(fila.readingSeconds, 130);
  const mia = await ctx.a.student.get(`/courses/${ctx.courseId}/activity/me`);
  assert.equal(mia.body.data.reading.totalMinutes, 2);
  // No suma al tiempo activo de la Parte B.
  assert.equal(mia.body.data.activeTime.weekMinutes, 0);
  const curso = await ctx.a.teacher.get(`/courses/${ctx.courseId}/activity`);
  assert.equal(curso.body.data[0].readingTotalMinutes, 2);
});

test('borrar un libro: solo la administración (o quien lo propuso mientras no esté publicado)', async () => {
  assert.equal((await ctx.a.teacher.delete(`/library/books/${ctx.bookId}`)).status, 403);
  assert.equal((await ctx.a.admin.delete(`/library/books/${ctx.readOnlyId}`)).status, 200);
  assert.equal((await ctx.a.student.get(`/library/books/${ctx.readOnlyId}`)).status, 404);
});
