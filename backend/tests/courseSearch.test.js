import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';
import { Announcement, Assignment, KnowledgeSource, Lesson, SourceVersion } from '../src/models/index.js';
import { fragmento, normalizar, terminosDe } from '../src/services/courseSearchService.js';

// Parte D: búsqueda del curso y publicaciones en el calendario, con datos temporales que se borran al final.
const ctx = {};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.busqueda@prueba.test');
  const platform = await loginAs('operador.busqueda@prueba.test');
  ctx.a = await setupInstitution(platform, 'Busqueda A');
  ctx.b = await setupInstitution(platform, 'Busqueda B');
  const { courseId, topicId } = await setupCourse(ctx.a, 'BUS-1');
  ctx.courseId = courseId;
  ctx.topicId = topicId;
  const t = ctx.a.teacher;

  ctx.lessonId = await publishLesson(t, topicId, 'Función lineal', 'La **función** lineal tiene pendiente constante.');
  const borrador = await t.post(`/topics/${topicId}/lessons`, { title: 'Función cuadrática (borrador)', bodyMd: 'Parábolas.' });
  ctx.draftLessonId = borrador.body.data.id;
  ctx.announcement = (await t.post(`/courses/${courseId}/announcements`, { title: 'Bienvenida', body: 'Revisen la guía de FUNCIONES antes del lunes.' })).body.data.id;
  ctx.material = (await t.post(`/courses/${courseId}/materials`, { title: 'Guía de ejercicios', url: 'https://ejemplo.test/guia' })).body.data.id;
  const tarea = await t.post(`/courses/${courseId}/assignments`, { title: 'Tarea de pendientes', instructions: 'Calcula la pendiente de tres rectas.', topicId });
  ctx.taskId = tarea.body.data.id;
  await t.patch(`/assignments/${ctx.taskId}`, { status: 'published' });
  const sesion = await t.post(`/courses/${courseId}/sessions`, { title: 'Repaso en vivo', startsAt: new Date(Date.now() + 86400000).toISOString(), meetingUrl: 'https://meet.ejemplo.test/x', topicId });
  ctx.sessionId = sesion.body.data.id;

  // Curso de otra institución con contenido parecido.
  const ajeno = await ctx.b.teacher.post('/courses', { code: 'BUS-B', title: 'Curso ajeno' });
  ctx.foreignCourseId = ajeno.body.data.id;
  await ctx.b.teacher.post(`/courses/${ctx.foreignCourseId}/announcements`, { title: 'Función secreta', body: 'No debe verse.' });
});

after(closeDatabase);

const buscar = (session, query = '', courseId = ctx.courseId) => session.get(`/courses/${courseId}/search${query ? `?${query}` : ''}`);
const titulos = (res) => res.body.data.map((item) => item.title);

test('normaliza sin tildes ni mayúsculas y arma fragmentos', () => {
  assert.equal(normalizar('FUNCIÓN Ñandú'), 'funcion nandu');
  assert.deepEqual(terminosDe('  Función   función lineal '), ['funcion', 'lineal']);
  assert.match(fragmento('Un texto con la **Función** en medio', ['funcion']), /Función/);
});

test('busca con y sin tildes y mayúsculas, y muestra tipo, módulo y fecha', async () => {
  for (const q of ['funcion', 'FUNCIÓN', 'Función']) {
    const res = await buscar(ctx.a.student, `q=${encodeURIComponent(q)}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.ok(titulos(res).includes('Función lineal'), q);
    assert.ok(titulos(res).includes('Bienvenida'), 'el texto del anuncio también cuenta');
  }
  const res = await buscar(ctx.a.student, 'q=funcion lineal');
  const leccion = res.body.data.find((item) => item.type === 'lesson');
  assert.equal(leccion.topicTitle, 'Tema 1');
  assert.equal(leccion.moduleTitle, 'Módulo 1');
  assert.ok(leccion.publishedAt);
  assert.match(leccion.snippet, /función lineal/i);
});

test('el estudiante no ve borradores; el docente sí, marcados', async () => {
  const alumno = await buscar(ctx.a.student, 'q=cuadratica');
  assert.equal(alumno.body.meta.total, 0);
  const docente = await buscar(ctx.a.teacher, 'q=cuadratica');
  assert.equal(docente.body.data[0].draft, true);
  assert.equal(docente.body.data[0].publishedAt, null);
});

test('cursos ajenos y de otra institución no se pueden buscar', async () => {
  assert.equal((await buscar(ctx.a.student, 'q=funcion', ctx.foreignCourseId)).status, 404);
  assert.equal((await buscar(ctx.b.student, 'q=funcion')).status, 404);
  const res = await buscar(ctx.a.teacher, 'q=secreta');
  assert.equal(res.body.meta.total, 0);
});

test('filtros: tipo, tema, módulo, autor, archivo, fechas, clase y orden', async () => {
  const s = ctx.a.student;
  const soloTareas = await buscar(s, 'types=assignment');
  assert.deepEqual(titulos(soloTareas), ['Tarea de pendientes']);
  const combinados = await buscar(s, 'types=assignment,announcement');
  assert.deepEqual(new Set(combinados.body.data.map((item) => item.type)), new Set(['assignment', 'announcement']));
  const porTema = await buscar(s, `topicId=${ctx.topicId}`);
  assert.ok(porTema.body.data.every((item) => item.topicId === ctx.topicId));
  assert.ok(porTema.body.data.length >= 3);
  const modulo = porTema.body.options.modules[0].id;
  assert.equal((await buscar(s, `moduleId=${modulo}`)).body.meta.total, porTema.body.meta.total);
  const autor = await buscar(s, `authorId=${ctx.a.teacher.user.id}`);
  assert.ok(autor.body.data.length >= 2 && autor.body.data.every((item) => item.author?.id === ctx.a.teacher.user.id));
  assert.equal((await buscar(s, 'withFile=1')).body.meta.total, 0, 'no hay archivos subidos');

  // Las fechas usan el día de publicación; una tarea retrocedida a la semana pasada sale solo en ese rango.
  await Assignment.update({ publishedAt: new Date('2026-01-05T15:00:00Z') }, { where: { id: ctx.taskId } });
  const enero = await buscar(s, 'from=2026-01-01&to=2026-01-31');
  assert.deepEqual(titulos(enero), ['Tarea de pendientes']);
  const viejos = await buscar(s, 'order=oldest');
  assert.equal(viejos.body.data[0].title, 'Tarea de pendientes');
  assert.equal((await buscar(s, 'from=2026-02-01&to=2026-01-01')).status, 422);

  // «Lo de una clase»: la clase misma y lo publicado ese día.
  const clase = await buscar(s, `sessionId=${ctx.sessionId}`);
  assert.ok(titulos(clase).includes('Repaso en vivo'));
  assert.ok(!titulos(clase).includes('Tarea de pendientes'));
});

test('paginación y validación de filtros', async () => {
  const pagina = await buscar(ctx.a.teacher, 'limit=2&page=1');
  assert.equal(pagina.body.data.length, 2);
  assert.ok(pagina.body.meta.totalPages >= 3);
  const segunda = await buscar(ctx.a.teacher, 'limit=2&page=2');
  assert.notDeepEqual(titulos(pagina), titulos(segunda));
  assert.equal((await buscar(ctx.a.teacher, 'limit=500')).status, 422);
  assert.equal((await buscar(ctx.a.teacher, 'types=usuarios')).status, 422);
  assert.equal((await buscar(ctx.a.teacher, `q=${'x'.repeat(101)}`)).status, 422);
});

test('caracteres especiales no rompen la consulta (inyección SQL)', async () => {
  for (const q of ["' OR 1=1 --", '%', '_', '\\', '"; DROP TABLE lessons; --', '<script>alert(1)</script>']) {
    const res = await buscar(ctx.a.teacher, `q=${encodeURIComponent(q)}`);
    assert.equal(res.status, 200, q);
    assert.equal(res.body.meta.total, 0, q);
  }
  assert.ok(await Lesson.count() > 0);
});

test('busca dentro del texto de los documentos indexados, respetando la lección en borrador', async () => {
  const fuente = await KnowledgeSource.create({
    institutionId: ctx.a.institutionId, courseId: ctx.courseId, origin: 'material', sourceKey: `material:${ctx.material}`, materialId: ctx.material, title: 'Guía de ejercicios',
  });
  const version = await SourceVersion.create({
    sourceId: fuente.id, courseId: ctx.courseId, versionNo: 1, contentHash: 'a'.repeat(64), state: 'ready', textContent: 'Capítulo 3. El teorema de Pitágoras relaciona los catetos.', charCount: 60,
  });
  await fuente.update({ activeVersionId: version.id });
  const res = await buscar(ctx.a.student, 'q=pitagoras catetos');
  const doc = res.body.data.find((item) => item.type === 'document');
  assert.ok(doc, JSON.stringify(res.body));
  assert.equal(doc.id, ctx.material);
  assert.match(doc.snippet, /Pitágoras/);
  // Un comodín escrito por la persona no encuentra todo.
  assert.equal((await buscar(ctx.a.student, 'q=%25%25')).body.data.filter((item) => item.type === 'document').length, 0);
});

test('la fecha de publicación se fija al publicar y no cambia al editar', async () => {
  const t = ctx.a.teacher;
  const nueva = await t.post(`/topics/${ctx.topicId}/lessons`, { title: 'Lección con fecha', bodyMd: 'Texto.' });
  const id = nueva.body.data.id;
  assert.equal((await Lesson.findByPk(id)).publishedAt, null);
  await t.patch(`/lessons/${id}`, { status: 'published' });
  const publicada = (await Lesson.findByPk(id)).publishedAt;
  assert.ok(publicada);
  await new Promise((listo) => { setTimeout(listo, 1100); });
  await t.patch(`/lessons/${id}`, { title: 'Lección con fecha (editada)' });
  const editada = await Lesson.findByPk(id);
  assert.equal(editada.publishedAt.getTime(), publicada.getTime());
  assert.ok(editada.updatedAt > publicada);
});

test('el calendario muestra las publicaciones en su fecha de publicación', async () => {
  const anuncio = await Announcement.findByPk(ctx.announcement);
  const desde = new Date(anuncio.createdAt.getTime() - 3600000).toISOString();
  const hasta = new Date(anuncio.createdAt.getTime() + 3600000).toISOString();
  const res = await ctx.a.student.get(`/me/calendar?from=${desde}&to=${hasta}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const publicados = res.body.data.items.filter((item) => item.type === 'published');
  assert.ok(publicados.some((item) => item.kind === 'announcement' && item.itemId === ctx.announcement));
  assert.ok(publicados.some((item) => item.kind === 'lesson' && item.itemId === ctx.lessonId));
  assert.ok(!publicados.some((item) => item.itemId === ctx.draftLessonId && item.kind === 'lesson'), 'sin borradores');
  assert.ok(res.body.data.courses[0].startedAt);

  // La tarea movida a enero aparece en enero y no hoy.
  assert.ok(!publicados.some((item) => item.kind === 'assignment'));
  const enero = await ctx.a.student.get('/me/calendar?from=2026-01-01T00:00:00Z&to=2026-01-31T00:00:00Z');
  assert.ok(enero.body.data.items.some((item) => item.type === 'published' && item.kind === 'assignment'));
});
