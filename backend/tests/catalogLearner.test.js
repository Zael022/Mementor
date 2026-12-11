import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson, PASSWORD } from './helpers.js';
import { AiUsageEvent, SafetyAlert, User } from '../src/models/index.js';
import { reserveQuestion } from '../src/services/usageService.js';
import { hashPassword } from '../src/utils/security.js';

// Parte J2b: el aprendiz público usa las herramientas de su curso del catálogo, siempre aparte del alumnado institucional.
const ctx = {};
const FICHA = {
  summary: 'Repasa fracciones desde cero con ejemplos de la vida diaria.', description: 'Curso abierto para repasar fracciones paso a paso.',
  objectives: 'Sumar y restar fracciones.', targetAudience: 'Personas adultas.', modality: 'virtual', language: 'es', level: 'beginner',
  selfPaced: true, priceAmount: 0, currency: 'CRC',
};

async function aprendiz(email) {
  await User.create({ email, displayName: `Aprendiz ${email.split('@')[0]}`, role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05' });
  return loginAs(email);
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.j2b@prueba.test');
  const platform = await loginAs('operador.j2b@prueba.test');
  ctx.a = await setupInstitution(platform, 'Aprendiz A');
  ({ courseId: ctx.internoId } = await setupCourse(ctx.a, 'INT-A'));
  const curso = await ctx.a.teacher.post('/courses', { code: 'PUB-J2B', title: 'Fracciones abiertas' });
  ctx.cursoId = curso.body.data.id;
  const modulo = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/modules`, { title: 'Fracciones' });
  ctx.temaId = (await ctx.a.teacher.post(`/modules/${modulo.body.data.id}/topics`, { title: 'Qué es una fracción' })).body.data.id;
  ctx.leccionId = await publishLesson(ctx.a.teacher, ctx.temaId, 'Partes de una fracción', 'Una fracción tiene numerador y denominador.');
  await ctx.a.teacher.patch(`/courses/${ctx.cursoId}`, { status: 'published' });
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/audience`, { audience: 'public' });
  await ctx.a.teacher.put(`/courses/${ctx.cursoId}/listing`, FICHA);
  await ctx.a.admin.post(`/courses/${ctx.cursoId}/listing/review`, { decision: 'publish' });
  const ficha = (await ctx.a.admin.get(`/courses/${ctx.cursoId}/listing`)).body.data.listing;
  ctx.ana = await aprendiz('ana.j2b@prueba.test');
  ctx.beto = await aprendiz('beto.j2b@prueba.test');
  ctx.sinCurso = await aprendiz('sin.curso.j2b@prueba.test');
  assert.equal((await ctx.ana.post(`/catalog/${ficha.id}/enroll`)).status, 201);
  assert.equal((await ctx.beto.post(`/catalog/${ficha.id}/enroll`)).status, 201);
});

after(closeDatabase);

test('tareas: el aprendiz entrega y ve su nota', async () => {
  const tarea = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/assignments`, { title: 'Ejercicios', instructions: 'Resuelve los ejercicios.', maxPoints: 10 });
  ctx.tareaId = tarea.body.data.id;
  await ctx.a.teacher.patch(`/assignments/${ctx.tareaId}`, { status: 'published' });
  assert.equal((await ctx.ana.get(`/courses/${ctx.cursoId}/assignments`)).status, 200);
  const entrega = await ctx.ana.post(`/assignments/${ctx.tareaId}/submission`, { body: 'Mis respuestas.' });
  assert.equal(entrega.status, 200, JSON.stringify(entrega.body));
  const calificada = await ctx.a.teacher.patch(`/submissions/${entrega.body.data.id}/grade`, { gradePoints: 9, feedback: 'Muy bien.' });
  assert.equal(calificada.status, 200, JSON.stringify(calificada.body));
  const vista = await ctx.ana.get(`/assignments/${ctx.tareaId}`);
  assert.equal(vista.body.data.submission.feedback, 'Muy bien.');
  // Una tarea del curso interno no existe para el aprendiz.
  const interna = await ctx.a.teacher.post(`/courses/${ctx.internoId}/assignments`, { title: 'Interna', instructions: 'Solo del colegio.', maxPoints: 10 });
  await ctx.a.teacher.patch(`/assignments/${interna.body.data.id}`, { status: 'published' });
  assert.equal((await ctx.ana.post(`/assignments/${interna.body.data.id}/submission`, { body: 'x' })).status, 404);
  assert.equal((await ctx.ana.get(`/courses/${ctx.cursoId}/my-grade`)).status, 200);
});

test('evaluaciones: intento, envío y resultado', async () => {
  const evaluacion = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/assessments`, { title: 'Cuestionario', topicId: ctx.temaId, maxAttempts: 1 });
  const id = evaluacion.body.data.id;
  const pregunta = await ctx.a.teacher.post(`/assessments/${id}/questions`, { stem: '¿Cuál es el denominador de 3/4?', explanation: 'El de abajo.', options: [{ body: '4', isCorrect: true }, { body: '3', isCorrect: false }] });
  await ctx.a.teacher.post(`/assessments/${id}/publish`);
  const intento = await ctx.ana.post(`/assessments/${id}/attempts`);
  assert.equal(intento.status, 201, JSON.stringify(intento.body));
  const correcta = pregunta.body.data.options.find((opcion) => opcion.body === '4')?.id
    ?? (await ctx.ana.get(`/assessments/${id}`)).body.data.questions[0].options.find((opcion) => opcion.body === '4').id;
  const envio = await ctx.ana.post(`/attempts/${intento.body.data.attemptId}/submit`, { answers: [{ questionId: pregunta.body.data.id, selectedOptionId: correcta }] });
  assert.equal(envio.status, 200, JSON.stringify(envio.body));
  assert.equal(envio.body.data.scorePct, 100);
  assert.equal((await ctx.ana.get(`/attempts/${intento.body.data.attemptId}/result`)).status, 200);
  assert.equal((await ctx.beto.get(`/attempts/${intento.body.data.attemptId}/result`)).status, 404);
});

test('clases en vivo: el aprendiz entra al enlace', async () => {
  const sesion = await ctx.a.teacher.post(`/courses/${ctx.cursoId}/sessions`, { title: 'Repaso', startsAt: new Date(Date.now() + 60000).toISOString(), durationMinutes: 45, meetingUrl: 'https://reunion.test/sala' });
  assert.equal(sesion.status, 201, JSON.stringify(sesion.body));
  assert.equal((await ctx.ana.get(`/courses/${ctx.cursoId}/sessions`)).body.data.length, 1);
  const entrar = await ctx.ana.post(`/sessions/${sesion.body.data.id}/join`);
  assert.equal(entrar.status, 200, JSON.stringify(entrar.body));
  assert.equal(entrar.body.data.meetingUrl, 'https://reunion.test/sala');
});

test('comentarios de la lección: solo entre las personas del curso', async () => {
  const pregunta = await ctx.ana.post(`/lessons/${ctx.leccionId}/comments`, { body: '¿Por qué el denominador no puede ser cero?' });
  assert.equal(pregunta.status, 201);
  const lista = await ctx.beto.get(`/lessons/${ctx.leccionId}/comments`);
  assert.equal(lista.body.data.length, 1);
  assert.equal(lista.body.data[0].author.isStaff, false);
  assert.equal((await ctx.sinCurso.get(`/lessons/${ctx.leccionId}/comments`)).status, 404);
  assert.equal((await ctx.a.student.get(`/lessons/${ctx.leccionId}/comments`)).status, 403); // el alumnado del colegio no está en el curso público
});

test('tutor: conversación en su curso y el consumo cuenta para la institución del curso', async () => {
  const hilo = await ctx.ana.post(`/courses/${ctx.cursoId}/tutor/threads`, { title: 'Dudas' });
  assert.equal(hilo.status, 201, JSON.stringify(hilo.body));
  assert.equal((await ctx.ana.post(`/courses/${ctx.internoId}/tutor/threads`, {})).status, 404);
  const usuario = await User.findOne({ where: { email: 'ana.j2b@prueba.test' } });
  const evento = await reserveQuestion(usuario, ctx.cursoId);
  assert.equal(Number(evento.institutionId), Number(ctx.a.institutionId));
  await AiUsageEvent.destroy({ where: { id: evento.id } });
});

test('biblioteca y lecturas: solo de la institución de su curso', async () => {
  const libros = await ctx.ana.get('/library/books');
  assert.equal(libros.status, 200, JSON.stringify(libros.body));
  assert.equal(libros.body.data.canUpload, false);
  assert.equal((await ctx.ana.get(`/courses/${ctx.cursoId}/readings`)).status, 200);
  assert.equal((await ctx.ana.get(`/courses/${ctx.internoId}/readings`)).status, 404);
  assert.equal((await ctx.sinCurso.get('/library/books')).status, 403);
});

test('Sala del catálogo: aparte del alumnado y de los docentes', async () => {
  const salas = await ctx.ana.get('/forums/rooms');
  assert.deepEqual(salas.body.data.rooms.map((sala) => sala.slug), [`catalogo-${ctx.a.institutionId}`, `curso-${ctx.cursoId}`]);
  assert.match(salas.body.data.rooms[0].title, /^Sala del catálogo · /);
  for (const persona of [ctx.ana, ctx.beto, ctx.a.student]) await persona.post('/forums/rules/accept');
  const tema = await ctx.ana.post(`/forums/rooms/catalogo-${ctx.a.institutionId}/topics`, { title: 'Hola a todas', body: '¿Alguien más empezó esta semana?' });
  assert.equal(tema.status, 201, JSON.stringify(tema.body));
  const visto = await ctx.beto.get(`/forums/topics/${tema.body.data.topicId}`); assert.equal(visto.status, 200, JSON.stringify(visto.body));
  // El alumnado institucional no ve la sala del catálogo, ni el aprendiz las del colegio.
  assert.equal((await ctx.a.student.get(`/forums/topics/${tema.body.data.topicId}`)).status, 404);
  assert.equal((await ctx.ana.get('/forums/rooms/institucion/topics')).status, 404);
  assert.equal((await ctx.ana.get(`/forums/rooms/curso-${ctx.internoId}/topics`)).status, 404);
  assert.equal((await ctx.sinCurso.get(`/forums/rooms/catalogo-${ctx.a.institutionId}/topics`)).status, 404);
  // Un reporte llega a la dirección de la institución que ofrece el curso.
  const mensajes = (await ctx.beto.get(`/forums/topics/${tema.body.data.topicId}`)).body.data.posts;
  assert.equal((await ctx.beto.post(`/forums/posts/${mensajes[0].id}/report`, { category: 'harassment', reason: 'Prueba' })).status, 201);
  const alerta = await SafetyAlert.findOne({ order: [['id', 'DESC']] });
  assert.equal(Number(alerta.institutionId), Number(ctx.a.institutionId));
  assert.match(alerta.placeLabel, /^Sala del catálogo/);
});

test('al salir del curso se pierden la sala y la biblioteca', async () => {
  assert.equal((await ctx.beto.delete(`/catalog/enrollments/${ctx.cursoId}`)).status, 204);
  assert.deepEqual((await ctx.beto.get('/forums/rooms')).body.data.rooms, []);
  assert.equal((await ctx.beto.get('/library/books')).status, 403);
  assert.equal((await ctx.beto.get(`/forums/rooms/catalogo-${ctx.a.institutionId}/topics`)).status, 404);
});
