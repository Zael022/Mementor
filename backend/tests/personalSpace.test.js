import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson, PASSWORD } from './helpers.js';
import { User } from '../src/models/index.js';
import { clock } from '../src/utils/clock.js';
import { hashPassword } from '../src/utils/security.js';

// Fase 4b: Pomodoro, metas y apuntes; todo privado de cada persona.
const ctx = {};
const realNow = clock.now;
let ahora = new Date('2026-12-09T15:00:00Z');
const avanzar = (minutos) => { ahora = new Date(ahora.getTime() + minutos * 60000); };

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.espacio@prueba.test');
  ctx.platform = await loginAs('operador.espacio@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Espacio A');
  ctx.b = await setupInstitution(ctx.platform, 'Espacio B');
  ({ courseId: ctx.courseId, topicId: ctx.topicId } = await setupCourse(ctx.a, 'ESP-1'));
  ({ courseId: ctx.cursoAjeno } = await setupCourse(ctx.b, 'ESP-2'));
  ctx.leccion = await publishLesson(ctx.a.teacher, ctx.topicId, 'Fracciones', 'Texto.');
  await User.create({ email: 'aprendiz.espacio@prueba.test', displayName: 'Aprendiz Espacio', role: 'learner', institutionId: null, status: 'active',
    passwordHash: await hashPassword(PASSWORD), publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05' });
  ctx.aprendiz = await loginAs('aprendiz.espacio@prueba.test');
  clock.now = () => new Date(ahora);
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

test('pomodoro: un bloque a la vez, el servidor recorta el tiempo y cuenta lo del día', async () => {
  const estudiante = ctx.a.student;
  assert.equal((await estudiante.get('/me/focus')).body.data.enabled, true);
  const inicio = await estudiante.post('/me/focus/sessions', { plannedMinutes: 25, courseId: ctx.courseId, label: 'Fracciones' });
  assert.equal(inicio.status, 201);
  assert.equal((await estudiante.post('/me/focus/sessions', { plannedMinutes: 25 })).status, 409);
  // Un curso ajeno no se puede vincular.
  assert.equal((await ctx.b.student.post('/me/focus/sessions', { plannedMinutes: 25, courseId: ctx.courseId })).status, 422);

  // Pide 90 minutos después de 10 reales: solo cuentan 10 y no queda completo.
  avanzar(10);
  const parcial = await estudiante.post(`/me/focus/sessions/${inicio.body.data.id}/finish`, { focusSeconds: 5400, completed: true });
  assert.equal(parcial.status, 200);
  assert.equal(parcial.body.data.focusMinutes, 10);
  assert.equal(parcial.body.data.completed, false);
  assert.equal((await estudiante.post(`/me/focus/sessions/${inicio.body.data.id}/finish`, { focusSeconds: 1 })).status, 409);

  const otro = await estudiante.post('/me/focus/sessions', { plannedMinutes: 25 });
  avanzar(26);
  const completo = await estudiante.post(`/me/focus/sessions/${otro.body.data.id}/finish`, { focusSeconds: 1500, completed: true });
  assert.equal(completo.body.data.completed, true);
  const resumen = (await estudiante.get('/me/focus')).body.data;
  assert.equal(resumen.today.minutes, 35);
  assert.equal(resumen.today.completed, 1);
  assert.equal(resumen.recent.length, 2);

  // Nadie más puede terminar ni ver la sesión de otra persona.
  const tercera = await estudiante.post('/me/focus/sessions', { plannedMinutes: 15 });
  assert.equal((await ctx.aprendiz.post(`/me/focus/sessions/${tercera.body.data.id}/finish`, { focusSeconds: 60 })).status, 404);
  assert.equal((await ctx.aprendiz.get('/me/focus')).body.data.recent.length, 0);
  // Una sesión olvidada se cierra sola y sin minutos.
  avanzar(60);
  const despues = (await estudiante.get('/me/focus')).body.data;
  assert.equal(despues.open, null);
  assert.equal(despues.today.minutes, 35);
});

test('pomodoro: se apaga con la flag y no está disponible para el personal', async () => {
  assert.equal((await ctx.platform.put('/platform/flags/pomodoro', { enabled: false })).status, 200);
  assert.equal((await ctx.aprendiz.get('/me/focus')).body.data.enabled, false);
  assert.equal((await ctx.aprendiz.post('/me/focus/sessions', { plannedMinutes: 25 })).status, 403);
  assert.equal((await ctx.platform.put('/platform/flags/pomodoro', { enabled: true })).status, 200);
  assert.equal((await ctx.aprendiz.get('/me/focus')).body.data.enabled, true);
  for (const persona of [ctx.a.teacher, ctx.a.admin, ctx.platform]) {
    assert.equal((await persona.get('/me/focus')).status, 403);
    assert.equal((await persona.get('/me/notes')).status, 403);
  }
});

test('metas: avance calculado por enfoque y lecciones, manual en las propias, y logro automático', async () => {
  const estudiante = ctx.a.student;
  const enfoque = await estudiante.post('/me/goals', { title: 'Estudiar 30 minutos', metric: 'focus_minutes', period: 'week', target: 30 });
  assert.equal(enfoque.status, 201);
  assert.equal(enfoque.body.data.progress, 35);
  assert.equal(enfoque.body.data.status, 'achieved');

  const lecciones = await estudiante.post('/me/goals', { title: 'Dos lecciones', metric: 'lessons', period: 'week', target: 2, courseId: ctx.courseId });
  assert.equal(lecciones.body.data.progress, 0);
  assert.equal((await estudiante.post(`/lessons/${ctx.leccion}/complete`, {})).status, 200);
  let lista = (await estudiante.get('/me/goals')).body.data;
  assert.equal(lista.find((m) => m.id === lecciones.body.data.id).progress, 1);
  assert.equal((await estudiante.patch(`/me/goals/${lecciones.body.data.id}`, { manualProgress: 5 })).status, 422);

  const propia = await estudiante.post('/me/goals', { title: 'Leer tres capítulos', metric: 'custom', target: 3 });
  assert.equal(propia.body.data.period, 'total');
  const avance = await estudiante.patch(`/me/goals/${propia.body.data.id}`, { manualProgress: 3 });
  assert.equal(avance.body.data.status, 'achieved');
  assert.equal((await estudiante.patch(`/me/goals/${propia.body.data.id}`, { status: 'achieved' })).status, 422);
  assert.equal((await estudiante.patch(`/me/goals/${propia.body.data.id}`, { status: 'archived' })).body.data.status, 'archived');
  lista = (await estudiante.get('/me/goals')).body.data;
  assert.ok(!lista.some((m) => m.id === propia.body.data.id));
  assert.ok((await estudiante.get('/me/goals?archived=1')).body.data.some((m) => m.id === propia.body.data.id));

  // Aislamiento: otra persona no ve, no cambia ni borra metas ajenas.
  assert.equal((await ctx.b.student.get('/me/goals')).body.data.length, 0);
  assert.equal((await ctx.b.student.patch(`/me/goals/${lecciones.body.data.id}`, { title: 'Ajena' })).status, 404);
  assert.equal((await ctx.b.student.delete(`/me/goals/${lecciones.body.data.id}`)).status, 404);
  assert.equal((await estudiante.post('/me/goals', { title: 'Ajena', metric: 'lessons', target: 1, courseId: ctx.cursoAjeno })).status, 422);
  assert.equal((await estudiante.post('/me/goals', { title: 'Mala', metric: 'lessons', target: 0 })).status, 422);
});

test('apuntes: privados, con búsqueda, fijados primero y validación del curso', async () => {
  const aprendiz = ctx.aprendiz;
  const primero = await aprendiz.post('/me/notes', { title: 'Ideas', body: 'Repasar fracciones equivalentes.' });
  assert.equal(primero.status, 201);
  const fijado = await aprendiz.post('/me/notes', { title: 'Vocabulario', body: 'Denominador: partes del entero.', pinned: true });
  let lista = (await aprendiz.get('/me/notes')).body.data;
  assert.deepEqual(lista.map((n) => n.id), [fijado.body.data.id, primero.body.data.id]);
  lista = (await aprendiz.get(`/me/notes?q=${encodeURIComponent('EQUIVALENTES')}`)).body.data;
  assert.deepEqual(lista.map((n) => n.id), [primero.body.data.id]);
  // Los comodines no tienen efecto especial: la búsqueda es por texto literal.
  assert.equal((await aprendiz.get('/me/notes?q=%25')).body.data.length, 0);

  const editado = await aprendiz.patch(`/me/notes/${primero.body.data.id}`, { body: 'Repasar fracciones y decimales.' });
  assert.equal(editado.body.data.body, 'Repasar fracciones y decimales.');
  assert.equal((await aprendiz.patch(`/me/notes/${primero.body.data.id}`, { courseId: ctx.courseId })).status, 422);

  assert.equal((await ctx.a.student.get('/me/notes')).body.data.length, 0);
  assert.equal((await ctx.a.student.patch(`/me/notes/${primero.body.data.id}`, { title: 'X' })).status, 404);
  assert.equal((await ctx.a.student.delete(`/me/notes/${primero.body.data.id}`)).status, 404);
  assert.equal((await aprendiz.delete(`/me/notes/${primero.body.data.id}`)).status, 204);
  assert.equal((await aprendiz.get('/me/notes')).body.data.length, 1);
  assert.equal((await aprendiz.post('/me/notes', { title: 'Extra', body: 'x', ownerId: 1 })).status, 422);
});

test('cursos vinculables: solo las matrículas activas de la persona', async () => {
  const cursos = (await ctx.a.student.get('/me/space/courses')).body.data;
  assert.deepEqual(cursos.map((c) => c.id), [ctx.courseId]);
  assert.deepEqual((await ctx.aprendiz.get('/me/space/courses')).body.data, []);
});
