import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';
import { AssessmentAttempt, AttemptExit, AuditLog, NotificationOutbox } from '../src/models/index.js';
import { notaFinal } from '../src/services/assessmentService.js';
import { pasoDe } from '../src/services/exitRules.js';
import { clock } from '../src/utils/clock.js';

// Parte H: control de salida de pestaña. El servidor decide con su propia hora; la nota de las respuestas no cambia.
const ctx = {};
const realNow = clock.now;
let desfase = 0;
const avanzar = (segundos) => { desfase += segundos * 1000; };
let evento = 0;
const nuevoEvento = () => `evento-${Date.now().toString(36)}-${evento += 1}`;

async function crearEvaluacion(titulo, { exit, maxAttempts = 3 } = {}) {
  const evaluacion = await ctx.a.teacher.post(`/courses/${ctx.courseId}/assessments`, { title: titulo, topicId: ctx.topicId, maxAttempts });
  const id = evaluacion.body.data.id;
  const preguntas = [];
  for (const [i, stem] of ['¿Cuánto es 1/2 + 1/2?', '¿Cuánto es 2/4 simplificado?'].entries()) {
    const pregunta = await ctx.a.teacher.post(`/assessments/${id}/questions`, { stem, points: 1, options: [{ body: i ? '1/2' : '1', isCorrect: true }, { body: 'Otra', isCorrect: false }] });
    preguntas.push(pregunta.body.data);
  }
  if (exit) assert.equal((await ctx.a.teacher.put(`/assessments/${id}/exit-control`, exit)).status, 200);
  assert.equal((await ctx.a.teacher.post(`/assessments/${id}/publish`)).status, 200);
  const detalle = await ctx.a.teacher.get(`/assessments/${id}`);
  return { id, preguntas: detalle.body.data.questions };
}

const correcta = (pregunta) => pregunta.options.find((opcion) => opcion.isCorrect).id;
const salir = (persona, intento, segundos, extra = {}) => {
  avanzar(segundos);
  return persona.post(`/attempts/${intento}/exits`, { eventId: nuevoEvento(), kind: 'hidden', durationMs: segundos * 1000, ...extra });
};

before(async () => {
  clock.now = () => new Date(Date.now() + desfase);
  await prepareDatabase();
  await createPlatformAdmin('operador.salidas@prueba.test');
  const platform = await loginAs('operador.salidas@prueba.test');
  ctx.a = await setupInstitution(platform, 'Salidas A');
  ({ courseId: ctx.courseId, topicId: ctx.topicId } = await setupCourse(ctx.a, 'SAL-1'));
  ctx.beto = await ctx.a.invite(ctx.a.admin, '/users', { email: 'beto.salidas@prueba.test', displayName: 'Beto Salidas', role: 'student' });
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/enrollments`, { studentId: ctx.beto.user.id });
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

test('escala y nota final: porcentaje de la nota, mínimo 0', () => {
  const evaluacion = { exitMode: 'penalize_finish', exitScale: null };
  assert.deepEqual([1, 2, 3, 4].map((n) => pasoDe(evaluacion, n).consequence), ['warning', 'penalty', 'penalty', 'finish']);
  assert.equal(pasoDe({ exitMode: 'penalize', exitScale: null }, 4).consequence, 'warning');
  assert.equal(notaFinal(80, 15), 68);
  assert.equal(notaFinal(80, 0), 80);
  assert.equal(notaFinal(0, 50), 0);
});

test('con el modo desactivado no pasa nada', async () => {
  const { id } = await crearEvaluacion('Sin control');
  const inicio = await ctx.a.student.post(`/assessments/${id}/attempts`);
  assert.equal(inicio.status, 201);
  const salida = await salir(ctx.a.student, inicio.body.data.attemptId, 30);
  assert.equal(salida.body.data.counted, false);
  assert.equal(await AttemptExit.count({ where: { attemptId: inicio.body.data.attemptId } }), 0);
});

test('«Solo registrar» cuenta las salidas sin consecuencias', async () => {
  const { id } = await crearEvaluacion('Solo registrar', { exit: { mode: 'log' } });
  assert.equal((await ctx.a.student.post(`/assessments/${id}/attempts`)).status, 409); // sin aceptar las reglas
  const inicio = await ctx.a.student.post(`/assessments/${id}/attempts`, { acceptExitRules: true });
  const intento = await AssessmentAttempt.findByPk(inicio.body.data.attemptId);
  assert.ok(intento.rulesAcceptedAt);
  for (let i = 0; i < 5; i += 1) {
    const salida = await salir(ctx.a.student, intento.id, 10);
    assert.equal(salida.body.data.consequence, 'none');
  }
  const estado = await ctx.a.student.get(`/attempts/${intento.id}/state`);
  assert.equal(estado.body.data.exitsCounted, 5);
  assert.equal(estado.body.data.penaltyPct, 0);
});

test('advertir, penalizar y finalizar: tolerancia, escala, sin dobles penalizaciones y entrega con lo respondido', async () => {
  const { id, preguntas } = await crearEvaluacion('Con control', { exit: { mode: 'penalize_finish' } });
  ctx.assessmentId = id;
  const inicio = await ctx.a.student.post(`/assessments/${id}/attempts`, { acceptExitRules: true });
  const intento = inicio.body.data.attemptId;
  ctx.attemptId = intento;
  // Un estudiante no puede informar eventos del intento de otra persona.
  assert.equal((await salir(ctx.beto, intento, 10)).status, 404);
  // Respuestas parciales guardadas en el servidor.
  assert.equal((await ctx.a.student.put(`/attempts/${intento}/draft`, { answers: [{ questionId: preguntas[0].id, selectedOptionId: correcta(preguntas[0]) }] })).status, 200);

  const corta = await salir(ctx.a.student, intento, 2);
  assert.equal(corta.body.data.counted, false);
  assert.equal(corta.body.data.notCountedReason, 'tolerance');
  const primera = await salir(ctx.a.student, intento, 8);
  assert.equal(primera.body.data.consequence, 'warning');
  assert.match(primera.body.data.message, /Advertencia/);
  const eventId = nuevoEvento();
  avanzar(9);
  const segunda = await ctx.a.student.post(`/attempts/${intento}/exits`, { eventId, kind: 'blur', durationMs: 9000 });
  assert.equal(segunda.body.data.consequence, 'penalty');
  assert.equal(segunda.body.data.penaltyPct, 5);
  // El mismo evento repetido no penaliza otra vez.
  const repetida = await ctx.a.student.post(`/attempts/${intento}/exits`, { eventId, kind: 'blur', durationMs: 9000 });
  assert.equal(repetida.body.data.penaltyPct, 5);
  assert.equal(repetida.body.data.exitsCounted, 2);
  // La pérdida de conexión no cuenta.
  const sinRed = await salir(ctx.a.student, intento, 60, { kind: 'offline' });
  assert.equal(sinRed.body.data.counted, false);
  assert.equal(sinRed.body.data.notCountedReason, 'offline');
  const tercera = await salir(ctx.a.student, intento, 5);
  assert.equal(tercera.body.data.penaltyPct, 15);
  assert.equal(tercera.body.data.limit, 4);
  const cuarta = await salir(ctx.a.student, intento, 5);
  assert.equal(cuarta.body.data.consequence, 'finish');
  assert.equal(cuarta.body.data.status, 'submitted');

  const fila = await AssessmentAttempt.findByPk(intento);
  assert.equal(fila.finishedByExits, true);
  assert.equal(Number(fila.scorePct), 50); // una de dos respondida y correcta
  assert.equal(Number(fila.finalScorePct), 42.5); // 50 menos el 15 %
  assert.ok(await NotificationOutbox.count({ where: { event: 'attempt.finished_by_exits', userId: ctx.a.student.user.id } }));
  // El estudiante ve sus salidas en el resultado y puede justificar.
  const resultado = await ctx.a.student.get(`/attempts/${intento}/result`);
  assert.equal(resultado.body.data.exitControl.finishedByExits, true);
  assert.equal(resultado.body.data.exitControl.connectionGaps.length, 1);
  assert.equal((await ctx.a.student.put(`/attempts/${intento}/exit-justification`, { text: 'Me llamaron de la casa.' })).status, 200);
});

test('no se cambia la configuración con intentos en curso; cada cambio queda auditado', async () => {
  const inicio = await ctx.beto.post(`/assessments/${ctx.assessmentId}/attempts`, { acceptExitRules: true });
  ctx.betoAttempt = inicio.body.data.attemptId;
  assert.equal((await ctx.a.teacher.put(`/assessments/${ctx.assessmentId}/exit-control`, { toleranceSeconds: 5 })).status, 409);
  assert.equal((await ctx.a.student.put(`/assessments/${ctx.assessmentId}/exit-control`, { toleranceSeconds: 5 })).status, 403);
  assert.ok(await AuditLog.count({ where: { action: 'assessment.exit_config_updated' } }) >= 2);
});

test('estudiante exento: sus salidas se registran sin penalizar; huecos al recargar cuentan, sin red no', async () => {
  const sinExcepcion = await ctx.a.teacher.put(`/assessments/${ctx.assessmentId}/exit-exemptions/${ctx.beto.user.id}`, { kind: 'exempt', note: 'Usa lector de pantalla.' });
  assert.equal(sinExcepcion.status, 200);
  const salida = await salir(ctx.beto, ctx.betoAttempt, 20);
  assert.equal(salida.body.data.notCountedReason, 'exempt');
  assert.equal((await ctx.a.teacher.delete(`/assessments/${ctx.assessmentId}/exit-exemptions/${ctx.beto.user.id}`)).status, 200);
  // Hueco con la pestaña visible (sin red): se anota aparte.
  avanzar(90);
  const latido = await ctx.beto.post(`/attempts/${ctx.betoAttempt}/beat`, {});
  assert.equal(latido.body.data.notCountedReason, 'offline');
  // Hueco al recargar la página: cuenta como salida.
  avanzar(90);
  const recarga = await ctx.beto.post(`/attempts/${ctx.betoAttempt}/beat`, { fresh: true });
  assert.equal(recarga.body.data.counted, true);
  assert.equal(recarga.body.data.consequence, 'warning');
  // El mismo latido repetido no cuenta dos veces.
  const otra = await ctx.beto.post(`/attempts/${ctx.betoAttempt}/beat`, { fresh: true });
  assert.equal(otra.body.data.exitsCounted, 1);
});

test('el tope limita la penalización total', async () => {
  const { id } = await crearEvaluacion('Con tope', { exit: { mode: 'penalize', scale: [{ type: 'penalty', pct: 40 }], penaltyCapPct: 50 } });
  const inicio = await ctx.beto.post(`/assessments/${id}/attempts`, { acceptExitRules: true });
  await salir(ctx.beto, inicio.body.data.attemptId, 10);
  const segunda = await salir(ctx.beto, inicio.body.data.attemptId, 10);
  assert.equal(segunda.body.data.penaltyPct, 50);
});

test('el docente anula una penalización y reabre un intento finalizado; todo auditado', async () => {
  const reporte = await ctx.a.teacher.get(`/assessments/${ctx.assessmentId}/exit-report`);
  assert.equal(reporte.status, 200);
  const fila = reporte.body.data.attempts.find((item) => item.attemptId === ctx.attemptId);
  assert.equal(fila.justification, 'Me llamaron de la casa.');
  assert.match(reporte.body.data.note, /no prueba/);
  const penalizacion = fila.exits.find((item) => item.consequence === 'penalty' && item.penaltyPct === 5);
  assert.equal((await ctx.a.teacher.post(`/attempt-exits/${penalizacion.id}/void`, { reason: 'x' })).status, 422);
  const anulada = await ctx.a.teacher.post(`/attempt-exits/${penalizacion.id}/void`, { reason: 'Se le cayó la conexión.' });
  assert.equal(anulada.status, 200, JSON.stringify(anulada.body));
  assert.equal(anulada.body.data.penaltyPct, 10);
  assert.equal(anulada.body.data.finalScorePct, 45);
  assert.ok(await AuditLog.findOne({ where: { action: 'attempt.exit_voided' } }));
  assert.ok(await NotificationOutbox.count({ where: { event: 'attempt.penalty_voided' } }));

  const reabierto = await ctx.a.teacher.post(`/attempts/${ctx.attemptId}/reopen`, { reason: 'Revisé la justificación.', minutes: 20 });
  assert.equal(reabierto.status, 200, JSON.stringify(reabierto.body));
  assert.equal(reabierto.body.data.status, 'in_progress');
  assert.ok(await AuditLog.findOne({ where: { action: 'attempt.reopened' } }));
  const estado = await ctx.a.student.get(`/attempts/${ctx.attemptId}/state`);
  assert.equal(estado.body.data.draftAnswers.length, 1);
  const { preguntas } = { preguntas: (await ctx.a.teacher.get(`/assessments/${ctx.assessmentId}`)).body.data.questions };
  const entrega = await ctx.a.student.post(`/attempts/${ctx.attemptId}/submit`, { answers: preguntas.map((pregunta) => ({ questionId: pregunta.id, selectedOptionId: correcta(pregunta) })) });
  assert.equal(entrega.status, 200, JSON.stringify(entrega.body));
  assert.equal(entrega.body.data.scorePct, 100);
  assert.equal(entrega.body.data.finalScorePct, 90); // sigue la penalización de −10 %
  assert.equal((await ctx.a.teacher.post(`/attempts/${ctx.attemptId}/exits/confirm`, { reason: 'Revisado con la familia.' })).status, 200);
  // Al cerrar la evaluación, resumen para el docente.
  assert.equal((await ctx.a.teacher.post(`/assessments/${ctx.assessmentId}/close`)).status, 200);
  assert.ok(await NotificationOutbox.count({ where: { event: 'assessment.exit_summary', userId: ctx.a.teacher.user.id } }));
});
