import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';
import { construirPlan } from '../src/services/diagnosticService.js';

// Parte J5a: diagnóstico sin estilos de aprendizaje, sin nota, con plan sugerido y privacidad.
const ctx = {};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.diagnostico@prueba.test');
  const platform = await loginAs('operador.diagnostico@prueba.test');
  ctx.a = await setupInstitution(platform, 'Diagnostico A');
  ctx.b = await setupInstitution(platform, 'Diagnostico B');
  ({ courseId: ctx.cursoId, topicId: ctx.tema1 } = await setupCourse(ctx.a, 'DIAG-1'));
  await publishLesson(ctx.a.teacher, ctx.tema1, 'Qué es una fracción', 'Una fracción tiene numerador y denominador.');
  ctx.modulo1 = (await ctx.a.teacher.get(`/courses/${ctx.cursoId}`)).body.data.modules[0].id;
  const modulo2 = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/modules`, { title: 'Operaciones' });
  ctx.modulo2 = modulo2.body.data.id;
  const tema2 = await ctx.a.teacher.post(`/modules/${ctx.modulo2}/topics`, { title: 'Suma de fracciones' });
  await publishLesson(ctx.a.teacher, tema2.body.data.id, 'Sumar con igual denominador', 'Se suman los numeradores.');
  // Una evaluación del curso para copiar una pregunta al diagnóstico.
  const evaluacion = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/assessments`, { title: 'Quiz 1', topicId: tema2.body.data.id, maxAttempts: 1 });
  ctx.preguntaEval = (await ctx.a.teacher.post(`/assessments/${evaluacion.body.data.id}/questions`, {
    stem: '¿Cuánto es 1/4 + 2/4?', explanation: 'Se suman numeradores.', options: [{ body: '3/4', isCorrect: true }, { body: '3/8', isCorrect: false }],
  })).body.data.id;
});

after(closeDatabase);

test('plan sugerido determinista', () => {
  const modulos = [{ id: 1, title: 'Base', lecciones: 2 }, { id: 2, title: 'Operaciones', lecciones: 4 }];
  const plan = construirPlan({ modulos, puntajes: { 1: 100, 2: 50 }, horasSemana: 2, ritmo: 'relaxed', formatos: ['examples', 'summary'] });
  assert.equal(plan.startModuleTitle, 'Operaciones');
  assert.equal(plan.estimatedWeeks, 1);
  assert.deepEqual(plan.studyPlan, { minutesPerSession: 60, studyDays: [2, 4] });
  assert.match(plan.steps.join(' '), /Primero ejemplos y resúmenes/);
  assert.equal(construirPlan({ modulos, puntajes: { 1: 90, 2: 85 }, horasSemana: 3 }).startModuleTitle, 'Operaciones');
  assert.equal(construirPlan({ modulos, puntajes: {}, horasSemana: 3 }).startModuleTitle, 'Base');
});

test('el docente activa, escribe y copia preguntas; la clave no sale hacia quien responde', async () => {
  // Sin activar, quien cursa no ve preguntas.
  assert.deepEqual((await ctx.a.student.get(`/courses/${ctx.cursoId}/diagnostic`)).body.data.questions, []);
  assert.equal((await ctx.a.student.put(`/courses/${ctx.cursoId}/diagnostic/config`, { enabled: true })).status, 403);
  assert.equal((await ctx.b.teacher.get(`/courses/${ctx.cursoId}/diagnostic/config`)).status, 404);
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.cursoId}/diagnostic/config`, { enabled: true, intro: 'Unos minutos para conocerte.' })).status, 200);
  const dos = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/diagnostic/questions`, { stem: '¿Qué indica el denominador?', moduleId: ctx.modulo1, options: [{ body: 'Las partes iguales del entero', isCorrect: true }, { body: 'Las partes tomadas', isCorrect: true }] });
  assert.equal(dos.status, 422);
  ctx.p1 = (await ctx.a.teacher.post(`/courses/${ctx.cursoId}/diagnostic/questions`, { stem: '¿Qué indica el denominador?', moduleId: ctx.modulo1, options: [{ body: 'Las partes iguales del entero', isCorrect: true }, { body: 'Las partes tomadas', isCorrect: false }] })).body.data.id;
  const copia = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/diagnostic/questions/import`, { questionId: ctx.preguntaEval });
  assert.equal(copia.status, 201, JSON.stringify(copia.body));
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.cursoId}/diagnostic/questions/import`, { questionId: ctx.preguntaEval })).body.error.code, 'ALREADY_IMPORTED');
  const config = (await ctx.a.teacher.get(`/courses/${ctx.cursoId}/diagnostic/config`)).body.data;
  assert.equal(config.questions.length, 2);
  assert.equal(config.questions[1].moduleId, ctx.modulo2); // tomado del tema de la pregunta original
  assert.equal(config.bank.length, 1);
  const vista = await ctx.a.student.get(`/courses/${ctx.cursoId}/diagnostic`);
  assert.equal(vista.body.data.questions.length, 2);
  assert.ok(!JSON.stringify(vista.body).includes('isCorrect'), 'la clave no sale');
  ctx.preguntas = vista.body.data.questions;
});

test('responder: calificación por módulo sin nota y plan sugerido', async () => {
  const [p1, p2] = ctx.preguntas;
  const respuesta = await ctx.a.student.post(`/courses/${ctx.cursoId}/diagnostic`, {
    answers: [{ questionId: p1.id, optionId: p1.options.find((opcion) => opcion.body.startsWith('Las partes iguales')).id }, { questionId: p2.id, optionId: p2.options.find((opcion) => opcion.body === '3/8').id }],
    hoursPerWeek: 4, pace: 'steady', formats: ['examples', 'video'], goals: 'Aprobar el curso', accessibilityNeeds: 'Letra grande',
  });
  assert.equal(respuesta.status, 200, JSON.stringify(respuesta.body));
  assert.deepEqual(respuesta.body.data.moduleScores, { [ctx.modulo1]: 100, [ctx.modulo2]: 0 });
  assert.equal(respuesta.body.data.plan.startModuleTitle, 'Operaciones');
  assert.equal(respuesta.body.data.plan.overallPct, 50);
  // No afecta la nota del curso.
  const nota = await ctx.a.student.get(`/courses/${ctx.cursoId}/my-grade`);
  assert.ok(!JSON.stringify(nota.body).includes('Diagn'));
});

test('el docente ve agregados y solo los conocimientos previos de cada persona', async () => {
  const resultados = (await ctx.a.teacher.get(`/courses/${ctx.cursoId}/diagnostic/results`)).body.data;
  assert.equal(resultados.total, 1);
  assert.deepEqual(resultados.formats, { examples: 1, video: 1 });
  assert.equal(resultados.accessibilityRequests, 1);
  assert.equal(resultados.people[0].overallPct, 50);
  const texto = JSON.stringify(resultados);
  assert.ok(!texto.includes('Letra grande') && !texto.includes('Aprobar el curso'), 'necesidades y metas no se muestran por persona');
  assert.equal((await ctx.a.student.get(`/courses/${ctx.cursoId}/diagnostic/results`)).status, 403);
});

test('saltar, borrar y copia de datos', async () => {
  const otra = ctx.a.student; // la misma persona borra el suyo y lo salta
  assert.equal((await otra.delete(`/courses/${ctx.cursoId}/diagnostic`)).status, 204);
  assert.equal((await otra.get(`/courses/${ctx.cursoId}/diagnostic`)).body.data.mine, null);
  assert.equal((await otra.post(`/courses/${ctx.cursoId}/diagnostic/skip`)).body.data.skipped, true);
  assert.equal((await ctx.a.teacher.get(`/courses/${ctx.cursoId}/diagnostic/results`)).body.data.skipped, 1);
  const copia = await otra.get('/me/data-export');
  assert.equal(copia.body.data.diagnostics.length, 1);
  // Desactivado: no se puede responder.
  await ctx.a.teacher.put(`/courses/${ctx.cursoId}/diagnostic/config`, { enabled: false });
  assert.equal((await otra.post(`/courses/${ctx.cursoId}/diagnostic`, { answers: [] })).body.error.code, 'DIAGNOSTIC_OFF');
});
