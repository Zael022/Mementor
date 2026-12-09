import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';

// Búsqueda global (componentes 07–08): solo cursos y contenido que la persona ya puede ver, aislados por institución.
const ctx = {};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.global@prueba.test');
  ctx.platform = await loginAs('operador.global@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Global A');
  ctx.b = await setupInstitution(ctx.platform, 'Global B');
  const { courseId, topicId } = await setupCourse(ctx.a, 'GLO-1');
  ctx.courseId = courseId;
  await publishLesson(ctx.a.teacher, topicId, 'Fotosíntesis publicada', 'Texto.');
  await ctx.a.teacher.post(`/topics/${topicId}/lessons`, { title: 'Fotosíntesis en borrador', bodyMd: 'Aún no.' });
  // Curso de la misma institución sin el estudiante matriculado.
  const otro = await ctx.a.teacher.post('/courses', { code: 'GLO-2', title: 'Fotosíntesis avanzada' });
  ctx.otroId = otro.body.data.id;
  await ctx.a.teacher.patch(`/courses/${ctx.otroId}`, { status: 'published' });
  // Otra institución con títulos parecidos.
  const ajeno = await setupCourse(ctx.b, 'GLO-B');
  await publishLesson(ctx.b.teacher, ajeno.topicId, 'Fotosíntesis secreta', 'No debe verse.');
});

after(closeDatabase);

const buscar = (sesion, q) => sesion.get(`/search?q=${encodeURIComponent(q)}`);
const titulos = (res) => res.body.data.items.map((item) => item.title);

test('el estudiante solo encuentra lo publicado de sus cursos', async () => {
  const res = await buscar(ctx.a.student, 'FOTOSINTESIS');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(titulos(res), ['Fotosíntesis publicada']);
  assert.equal(res.body.data.items[0].courseId, ctx.courseId);
  assert.equal(res.body.data.items[0].courseTitle, 'Curso GLO-1');
  // No matriculado: el curso no aparece aunque coincida.
  assert.equal(res.body.data.courses.some((curso) => curso.id === ctx.otroId), false);
});

test('el docente ve sus borradores marcados y nunca otra institución', async () => {
  const res = await buscar(ctx.a.teacher, 'fotosintesis');
  assert.ok(titulos(res).includes('Fotosíntesis en borrador'));
  assert.equal(res.body.data.items.find((item) => item.title === 'Fotosíntesis en borrador').draft, true);
  assert.ok(res.body.data.courses.some((curso) => curso.id === ctx.otroId));
  assert.equal(titulos(res).includes('Fotosíntesis secreta'), false);
  const ajeno = await buscar(ctx.b.student, 'fotosintesis');
  assert.deepEqual(titulos(ajeno), ['Fotosíntesis secreta']);
});

test('sin texto, sin sesión o con roles sin cursos no devuelve contenido', async () => {
  assert.equal((await buscar(ctx.a.student, '   ')).status, 422);
  assert.equal((await ctx.a.student.get(`/search?q=x&extra=1`)).status, 422);
  const plataforma = await buscar(ctx.platform, 'fotosintesis');
  assert.deepEqual(plataforma.body.data, { courses: [], items: [] });
  const { request, app } = await import('./helpers.js');
  assert.equal((await request(app).get('/api/v1/search?q=fotosintesis')).status, 401);
});
