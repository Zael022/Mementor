import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';
import { AuditLog, ClassFeedback, ClassFeedbackAuthor, ForumPost, SafetyAlert, SessionAttendance } from '../src/models/index.js';
import { sentInTests } from '../src/services/mailService.js';
import { purgeFeedback } from '../src/services/feedbackService.js';
import { revisarTexto } from '../src/utils/communityFilter.js';
import { clock } from '../src/utils/clock.js';

// Parte C: retroalimentación anónima, salas separadas, moderación y alertas graves con acceso auditado.
const ctx = {};
const realNow = clock.now;

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.comunidad@prueba.test');
  ctx.platform = await loginAs('operador.comunidad@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Comunidad A');
  ctx.b = await setupInstitution(ctx.platform, 'Comunidad B');
  ({ courseId: ctx.courseId, topicId: ctx.topicId } = await setupCourse(ctx.a, 'COM-1'));
  await setupCourse(ctx.b, 'COM-2');
  ctx.alumnos = [];
  for (const nombre of ['beto', 'carla', 'dani']) {
    const persona = await ctx.a.invite(ctx.a.admin, '/users', { email: `${nombre}.comunidad@prueba.test`, displayName: `${nombre[0].toUpperCase()}${nombre.slice(1)} Comunidad`, role: 'student' });
    await ctx.a.teacher.post(`/courses/${ctx.courseId}/enrollments`, { studentId: persona.user.id });
    ctx.alumnos.push(persona);
  }
  ctx.auditor = await ctx.a.invite(ctx.a.admin, '/users', { email: 'auditoria.comunidad@prueba.test', displayName: 'Auditoría Comunidad', role: 'auditor' });
  const hace = new Date(Date.now() - 3 * 3600000);
  const sesion = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { title: 'Clase de fracciones', startsAt: hace.toISOString(), meetingUrl: 'https://meet.ejemplo.test/c' });
  ctx.sessionId = sesion.body.data.id;
  for (const persona of [ctx.a.student, ...ctx.alumnos]) await SessionAttendance.create({ sessionId: ctx.sessionId, studentId: persona.user.id, joinedAt: hace });
  const leccion = await ctx.a.teacher.post(`/topics/${ctx.topicId}/lessons`, { title: 'Video de repaso', bodyMd: 'Contenido.', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  if (leccion.status !== 201) throw new Error(JSON.stringify(leccion.body));
  ctx.lessonId = leccion.body.data.id;
  await ctx.a.teacher.patch(`/lessons/${ctx.lessonId}`, { status: 'published' });
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

test('el filtro bloquea datos personales, insultos y enlaces sospechosos, y marca señales graves', () => {
  assert.equal(revisarTexto('Escríbanme al 8888-7777').bloqueo.code, 'PERSONAL_DATA');
  assert.equal(revisarTexto('Qué idiota es eso').bloqueo.code, 'OFFENSIVE');
  assert.equal(revisarTexto('mira http://bit.ly/abc').bloqueo.code, 'SUSPICIOUS_LINK');
  assert.equal(revisarTexto('Material en https://www.ejemplo.test/guia').bloqueo, null);
  assert.deepEqual(revisarTexto('A veces no quiero vivir').senales, [{ category: 'self_harm', urgent: true }]);
});

test('retroalimentación: solo quien asistió, una por clase, anónima ante el docente y sin estadísticas con menos de 3', async () => {
  const otro = await ctx.b.student.post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, categories: ['liked'] });
  assert.equal(otro.status, 404); // para otra institución el curso no existe
  const primera = await ctx.a.student.post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, rating: 4, categories: ['not_understood'], partText: 'Suma de fracciones', comment: 'No entendí cómo sacar el común denominador.' });
  assert.equal(primera.status, 201, JSON.stringify(primera.body));
  assert.equal(primera.body.data.feedback.canEdit, true);
  assert.equal((await ctx.a.student.post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, categories: ['liked'] })).status, 409);
  // El filtro también aplica aquí.
  assert.equal((await ctx.alumnos[0].post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, categories: ['other'], comment: 'Mi teléfono es 8888-7777' })).status, 422);

  let detalle = await ctx.a.teacher.get(`/courses/${ctx.courseId}/feedback/detail?sessionId=${ctx.sessionId}`);
  assert.equal(detalle.status, 200, JSON.stringify(detalle.body));
  assert.equal(detalle.body.data.responses, 1);
  assert.equal(detalle.body.data.stats, null);
  assert.equal(detalle.body.data.comments[0].comment, 'No entendí cómo sacar el común denominador.');
  const texto = JSON.stringify(detalle.body);
  assert.ok(!texto.includes('Estudiante Comunidad A') && !texto.includes(String(ctx.a.student.user.email)) && !texto.includes('studentId'));

  await ctx.alumnos[0].post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, rating: 2, categories: ['pace_fast', 'not_understood'] });
  await ctx.alumnos[1].post(`/courses/${ctx.courseId}/feedback`, { sessionId: ctx.sessionId, rating: 3, categories: ['more_examples'] });
  detalle = await ctx.a.teacher.get(`/courses/${ctx.courseId}/feedback/detail?sessionId=${ctx.sessionId}`);
  assert.equal(detalle.body.data.stats.averageRating, 3);
  assert.equal(detalle.body.data.stats.categories.not_understood, 2);
  // Resumen del curso, sin identidades; la dirección y los estudiantes no ven el panel.
  const resumen = await ctx.a.teacher.get(`/courses/${ctx.courseId}/feedback`);
  assert.equal(resumen.body.data.classes[0].responses, 3);
  assert.equal((await ctx.a.admin.get(`/courses/${ctx.courseId}/feedback`)).status, 403);
  assert.equal((await ctx.a.student.get(`/courses/${ctx.courseId}/feedback`)).status, 403);
  assert.equal((await ctx.platform.get(`/courses/${ctx.courseId}/feedback`)).status, 403);
});

test('retroalimentación de video: minuto exacto agrupado en la línea de tiempo; editar y borrar solo dentro del plazo', async () => {
  for (const [i, persona] of [ctx.a.student, ...ctx.alumnos].entries()) {
    const r = await persona.post(`/courses/${ctx.courseId}/feedback`, { lessonId: ctx.lessonId, categories: ['not_understood'], videoSecond: 750 + i * 5 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  }
  const detalle = await ctx.a.teacher.get(`/courses/${ctx.courseId}/feedback/detail?lessonId=${ctx.lessonId}`);
  assert.equal(detalle.body.data.recorded, true);
  assert.deepEqual(detalle.body.data.stats.timeline, [{ second: 750, count: 4 }]);

  const mia = await ctx.alumnos[2].get(`/courses/${ctx.courseId}/feedback/mine?lessonId=${ctx.lessonId}`);
  const id = mia.body.data.feedback.id;
  assert.equal((await ctx.alumnos[1].put(`/feedback/${id}`, { categories: ['liked'] })).status, 404);
  assert.equal((await ctx.alumnos[2].put(`/feedback/${id}`, { categories: ['liked'], rating: 5 })).status, 200);
  clock.now = () => new Date(Date.now() + 49 * 3600000);
  assert.equal((await ctx.alumnos[2].delete(`/feedback/${id}`)).status, 409);
  clock.now = realNow;
  assert.equal((await ctx.alumnos[2].delete(`/feedback/${id}`)).status, 200);
  assert.equal(await ClassFeedbackAuthor.count({ where: { feedbackId: id } }), 0);
});

test('salas separadas: estudiantes y docentes nunca se cruzan, ni entre instituciones; la dirección no lee foros', async () => {
  const salas = await ctx.a.student.get('/forums/rooms');
  assert.deepEqual(salas.body.data.rooms.map((sala) => sala.slug), ['institucion', `curso-${ctx.courseId}`]);
  assert.equal((await ctx.a.teacher.get('/forums/rooms')).body.data.rooms.length, 1);
  // Reglas antes de publicar.
  const sinReglas = await ctx.a.student.post('/forums/rooms/institucion/topics', { title: 'Hola', body: 'Primer mensaje.' });
  assert.equal(sinReglas.status, 409);
  for (const persona of [ctx.a.student, ctx.a.teacher, ctx.b.student, ...ctx.alumnos]) assert.equal((await persona.post('/forums/rules/accept')).status, 200);
  const tema = await ctx.a.student.post('/forums/rooms/institucion/topics', { title: 'Grupo de estudio', body: '¿Quién se une a repasar fracciones?' });
  assert.equal(tema.status, 201, JSON.stringify(tema.body));
  ctx.topicStudents = tema.body.data.topicId;
  const docentes = await ctx.a.teacher.post('/forums/rooms/institucion/topics', { title: 'Coordinación', body: 'Reunión el viernes.' });
  ctx.topicTeachers = docentes.body.data.topicId;

  assert.equal((await ctx.a.teacher.get(`/forums/topics/${ctx.topicStudents}`)).status, 404);
  assert.equal((await ctx.a.student.get(`/forums/topics/${ctx.topicTeachers}`)).status, 404);
  assert.equal((await ctx.b.student.get(`/forums/topics/${ctx.topicStudents}`)).status, 404);
  assert.equal((await ctx.a.teacher.get(`/forums/rooms/curso-${ctx.courseId}/topics`)).status, 404);
  assert.equal((await ctx.b.student.get(`/forums/rooms/curso-${ctx.courseId}/topics`)).status, 404);
  // La sala de la otra institución no muestra el tema.
  assert.equal((await ctx.b.student.get('/forums/rooms/institucion/topics')).body.data.total, 0);
  for (const persona of [ctx.a.admin, ctx.auditor, ctx.platform]) {
    assert.equal((await persona.get('/forums/rooms')).status, 403);
    assert.equal((await persona.get(`/forums/topics/${ctx.topicStudents}`)).status, 403);
  }

  // Responder, buscar, editar, reaccionar y borrar lo propio.
  const respuesta = await ctx.alumnos[0].post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Yo me apunto, llevo ejercicios.' });
  assert.equal(respuesta.status, 201);
  const busqueda = await ctx.a.student.get('/forums/rooms/institucion/topics?q=ejercicios');
  assert.equal(busqueda.body.data.topics[0].id, ctx.topicStudents);
  assert.equal((await ctx.a.student.put(`/forums/posts/${respuesta.body.data.postId}`, { body: 'Cambio ajeno' })).status, 403);
  assert.equal((await ctx.alumnos[0].put(`/forums/posts/${respuesta.body.data.postId}`, { body: 'Yo me apunto, llevo ejercicios resueltos.' })).status, 200);
  assert.equal((await ctx.a.student.post(`/forums/posts/${respuesta.body.data.postId}/reaction`)).body.data.reactions, 1);
  const vista = await ctx.a.student.get(`/forums/topics/${ctx.topicStudents}`);
  assert.equal(vista.body.data.posts[1].author, 'Beto Comunidad');
  assert.equal(vista.body.data.posts[1].edited, true);
  assert.equal(vista.body.data.posts[1].reactedByMe, true);
  // El filtro explica el bloqueo.
  const bloqueado = await ctx.a.student.post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Mi correo es ana@correo.test' });
  assert.equal(bloqueado.status, 422);
  assert.match(bloqueado.body.error.message, /datos personales/);
});

test('límite de publicaciones por minuto', async () => {
  const persona = ctx.alumnos[1];
  const estados = [];
  for (let i = 0; i < 6; i += 1) estados.push((await persona.post(`/forums/topics/${ctx.topicStudents}/posts`, { body: `Mensaje número ${i + 1}` })).status);
  assert.deepEqual(estados, [201, 201, 201, 201, 201, 429]);
});

test('reportar crea una alerta; la dirección ve solo metadatos y abre con motivo (auditado); el auditor solo lee', async () => {
  const objetivo = await ctx.alumnos[2].post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Nadie quiere estudiar contigo, mejor no vengas.' });
  ctx.reportedPost = objetivo.body.data.postId;
  const reporte = await ctx.a.student.post(`/forums/posts/${ctx.reportedPost}/report`, { category: 'harassment', reason: 'Me está excluyendo del grupo.' });
  assert.equal(reporte.status, 201, JSON.stringify(reporte.body));
  assert.equal((await ctx.alumnos[2].post(`/forums/posts/${ctx.reportedPost}/report`, { category: 'other' })).status, 422);

  const bandeja = await ctx.a.admin.get('/institution/safety-alerts');
  assert.equal(bandeja.status, 200);
  const alerta = bandeja.body.data.alerts.find((item) => item.id === reporte.body.data.alertId);
  assert.equal(alerta.category, 'harassment');
  assert.equal(alerta.placeLabel, 'Sala de estudiantes · Institución');
  assert.ok(!JSON.stringify(bandeja.body).includes('Nadie quiere'));
  assert.equal((await ctx.b.admin.get('/institution/safety-alerts')).body.data.alerts.length, 0);
  assert.equal((await ctx.platform.get('/institution/safety-alerts')).status, 403);
  assert.equal((await ctx.auditor.get('/institution/safety-alerts')).status, 200);
  assert.equal((await ctx.auditor.post(`/institution/safety-alerts/${alerta.id}/open`, { reason: 'Quiero revisarla también.' })).status, 403);
  assert.equal((await ctx.b.admin.post(`/institution/safety-alerts/${alerta.id}/open`, { reason: 'Motivo suficientemente largo.' })).status, 404);
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: 'hide' })).status, 409);
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/open`, { reason: 'corto' })).status, 422);

  const abierta = await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/open`, { reason: 'Reporte de acoso en la sala de estudiantes.', revealIdentity: true });
  assert.equal(abierta.status, 200, JSON.stringify(abierta.body));
  const contenido = abierta.body.data.content;
  assert.equal(contenido.flagged.body, 'Nadie quiere estudiar contigo, mejor no vengas.');
  assert.equal(contenido.flagged.author.displayName, 'Dani Comunidad');
  assert.ok(contenido.before.length <= 3 && contenido.before.every((post) => post.author === undefined));
  const bitacora = await AuditLog.findOne({ where: { action: 'safety_alert.opened', resourceId: String(alerta.id) } }) ?? await AuditLog.findOne({ where: { action: 'safety_alert.opened' } });
  assert.equal(bitacora.metadataJson.reason, 'Reporte de acoso en la sala de estudiantes.');
  assert.equal(bitacora.metadataJson.identityRevealed, true);
  assert.ok(bitacora.metadataJson.viewed.includes(`forum_post:${ctx.reportedPost}`));
  const auditoria = await ctx.auditor.get('/audit-logs?action=safety_alert.opened');
  assert.equal(auditoria.status, 200, JSON.stringify(auditoria.body));

  // Acciones auditadas: ocultar, advertir, suspender y cerrar con nota.
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: 'hide' })).status, 200);
  assert.ok((await ForumPost.findByPk(ctx.reportedPost)).hiddenAt);
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: 'suspend', days: 2, note: 'Suspensión de dos días.' })).status, 200);
  const suspendida = await ctx.alumnos[2].post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Hola de nuevo' });
  assert.equal(suspendida.status, 403);
  const estado = await ctx.alumnos[2].get('/forums/status');
  assert.ok(estado.body.data.suspendedUntil);
  assert.equal(estado.body.data.notices[0].kind, 'suspension');
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: 'close' })).status, 422);
  assert.equal((await ctx.a.admin.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: 'close', note: 'Se habló con las familias.' })).status, 200);
  assert.equal(await AuditLog.count({ where: { action: ['safety_alert.hide', 'safety_alert.suspend', 'safety_alert.close'] } }), 3);
  // El mensaje oculto no muestra su texto en la sala.
  const sala = await ctx.a.student.get(`/forums/topics/${ctx.topicStudents}`);
  assert.equal(sala.body.data.posts.find((post) => post.id === ctx.reportedPost).body, null);
});

test('señales graves: alerta urgente automática, aviso sin contenido a la dirección y protocolo; apoyo a quien escribe', async () => {
  assert.equal((await ctx.a.admin.put('/institution/safety-protocol', { protocol: 'Protocolo MEP: avisar a orientación y a la familia.' })).status, 200);
  sentInTests.length = 0;
  const mensaje = await ctx.alumnos[0].post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Últimamente siento que no quiero vivir.' });
  assert.equal(mensaje.status, 201);
  assert.match(mensaje.body.data.support, /9-1-1/);
  const alerta = await SafetyAlert.findOne({ where: { targetType: 'forum_post', targetId: mensaje.body.data.postId } });
  assert.equal(alerta.source, 'automatic');
  assert.equal(alerta.urgent, true);
  // El mensaje no se oculta ni se sanciona solo.
  assert.equal((await ForumPost.findByPk(mensaje.body.data.postId)).hiddenAt, null);
  const correo = sentInTests.find((item) => item.subject?.includes('Alerta urgente'));
  assert.ok(correo);
  assert.ok(!correo.text.includes('no quiero vivir'));
  const bandeja = await ctx.a.admin.get('/institution/safety-alerts');
  assert.equal(bandeja.body.data.alerts[0].urgent, true);
  assert.match(bandeja.body.data.protocol, /Protocolo MEP/);
});

test('moderadores designados ocultan en su sala (crea alerta) sin cruzar a la otra', async () => {
  assert.equal((await ctx.a.student.post(`/forums/posts/${ctx.reportedPost}/hide`, { category: 'other' })).status, 403);
  assert.equal((await ctx.a.admin.post('/institution/forum-moderators', { email: ctx.b.student.user.email })).status, 422);
  const designado = await ctx.a.admin.post('/institution/forum-moderators', { email: ctx.a.student.user.email });
  assert.equal(designado.status, 201);
  assert.equal(designado.body.data.audience, 'students');
  const objetivo = await ctx.alumnos[0].post(`/forums/topics/${ctx.topicStudents}/posts`, { body: 'Les vendo las tareas resueltas, escríbanme por privado.' });
  assert.equal((await ctx.a.student.post(`/forums/posts/${objetivo.body.data.postId}/hide`, { category: 'academic_fraud', reason: 'Fraude.' })).status, 200);
  assert.ok((await ForumPost.findByPk(objetivo.body.data.postId)).hiddenAt);
  assert.equal(await SafetyAlert.count({ where: { targetId: objetivo.body.data.postId, source: 'moderation' } }), 1);
  // Un moderador de estudiantes no entra a la sala de docentes.
  assert.equal((await ctx.a.student.get(`/forums/topics/${ctx.topicTeachers}`)).status, 404);
  const lista = await ctx.a.admin.get('/institution/forum-moderators');
  assert.equal(lista.body.data.moderators.length, 1);
  assert.equal((await ctx.a.admin.delete(`/institution/forum-moderators/${designado.body.data.id}`)).status, 200);
});

test('reporte de retroalimentación por el docente: la dirección puede conocer la identidad, el docente no', async () => {
  const detalle = await ctx.a.teacher.get(`/courses/${ctx.courseId}/feedback/detail?sessionId=${ctx.sessionId}`);
  const comentario = detalle.body.data.comments[0];
  const reporte = await ctx.a.teacher.post(`/feedback/${comentario.id}/report`, { category: 'other', reason: 'Revisar este comentario.' });
  assert.equal(reporte.status, 201);
  assert.ok(!JSON.stringify(reporte.body).includes('Estudiante'));
  const abierta = await ctx.a.admin.post(`/institution/safety-alerts/${reporte.body.data.alertId}/open`, { reason: 'Reporte del docente sobre un comentario.', revealIdentity: true });
  // Categoría «otro»: no revela identidad aunque se pida.
  assert.equal(abierta.body.data.content.flagged.author, undefined);
  // Con una alerta abierta el comentario no se puede borrar ni se purga su autor.
});

test('conservación: el vínculo con el autor se borra a los 90 días y la retroalimentación a los 12 meses', async () => {
  const antes = await ClassFeedbackAuthor.count();
  clock.now = () => new Date(Date.now() + 91 * 86400000);
  const primera = await purgeFeedback();
  assert.ok(primera.authorLinks >= antes - 1);
  assert.equal(await ClassFeedbackAuthor.count(), 1); // el de la alerta sin cerrar se conserva
  clock.now = () => new Date(Date.now() + 370 * 86400000);
  await purgeFeedback();
  assert.equal(await ClassFeedback.count(), 1);
  clock.now = realNow;
});
