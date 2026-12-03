import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';
import { NotificationOutbox, UserPreference } from '../src/models/index.js';
import { sentInTests } from '../src/services/mailService.js';
import { corteDiario, processNotificationOutbox } from '../src/services/notificationService.js';
import { clock } from '../src/utils/clock.js';

// Parte F: avisos por correo de lo que cambia el docente, con datos temporales que se borran al final.
const ctx = {};
const realNow = clock.now;

before(async () => {
  process.env.NOTIFY_GROUP_MINUTES = '0';
  await prepareDatabase();
  await createPlatformAdmin('operador.avisos@prueba.test');
  const platform = await loginAs('operador.avisos@prueba.test');
  ctx.a = await setupInstitution(platform, 'Avisos A');
  ctx.b = await setupInstitution(platform, 'Avisos B');
  ({ courseId: ctx.courseId, topicId: ctx.topicId } = await setupCourse(ctx.a, 'AVI-1'));
  ctx.beto = await ctx.a.invite(ctx.a.admin, '/users', { email: 'beto.avisos@prueba.test', displayName: 'Beto Avisos', role: 'student' });
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/enrollments`, { studentId: ctx.beto.user.id });
  // Otro curso de la misma institución y uno de otra institución: nunca reciben avisos de AVI-1.
  ctx.carla = await ctx.a.invite(ctx.a.admin, '/users', { email: 'carla.avisos@prueba.test', displayName: 'Carla Avisos', role: 'student' });
  const otro = await ctx.a.teacher.post('/courses', { code: 'AVI-2', title: 'Curso AVI-2' });
  await ctx.a.teacher.patch(`/courses/${otro.body.data.id}`, { status: 'published' });
  await ctx.a.teacher.post(`/courses/${otro.body.data.id}/enrollments`, { studentId: ctx.carla.user.id });
  await setupCourse(ctx.b, 'AVI-B');
  // Todo al momento para las pruebas (el resumen diario se prueba aparte).
  for (const persona of [ctx.a.student, ctx.beto, ctx.carla, ctx.b.student]) {
    await persona.patch('/me/preferences', { notifyPublications: 'immediate' });
  }
});

after(async () => {
  clock.now = realNow;
  delete process.env.NOTIFY_GROUP_MINUTES;
  await closeDatabase();
});

beforeEach(async () => {
  clock.now = realNow;
  await NotificationOutbox.destroy({ where: {} });
  sentInTests.length = 0;
});

const correosPara = (email) => sentInTests.filter((correo) => correo.to === email);

test('publicar avisa solo a los matriculados del curso, con asunto claro y enlace directo', async () => {
  const leccion = await publishLesson(ctx.a.teacher, ctx.topicId, 'Fracciones', 'Contenido.');
  const resultado = await processNotificationOutbox();
  assert.equal(resultado.sent, 2, JSON.stringify(resultado));
  const [correo] = correosPara(ctx.a.student.user.email);
  assert.equal(correo.subject, '[Curso AVI-1] Nueva lección: Fracciones');
  assert.match(correo.text, new RegExp(`/estudiante/lecciones/${leccion}`));
  assert.match(correo.text, /\/baja-avisos\?token=/);
  assert.match(correo.text, /\/configuracion#avisos/);
  assert.equal(correosPara(ctx.carla.user.email).length, 0);
  assert.equal(correosPara(ctx.b.student.user.email).length, 0);
  // Editar la lección publicada no vuelve a avisar su publicación.
  await ctx.a.teacher.patch(`/lessons/${leccion}`, { title: 'Fracciones (corregida)' });
  assert.equal((await processNotificationOutbox()).sent, 0);
});

test('la calificación llega solo al estudiante calificado y sin la nota', async () => {
  const tarea = await ctx.a.teacher.post(`/courses/${ctx.courseId}/assignments`, { title: 'Tarea calificada', instructions: 'Hazla.', maxPoints: 20 });
  await ctx.a.teacher.patch(`/assignments/${tarea.body.data.id}`, { status: 'published' });
  const entrega = await ctx.a.student.post(`/assignments/${tarea.body.data.id}/submission`, { body: 'Mi entrega.' });
  assert.equal(entrega.status, 200, JSON.stringify(entrega.body));
  await processNotificationOutbox();
  sentInTests.length = 0;
  await ctx.a.teacher.patch(`/submissions/${entrega.body.data.id}/grade`, { gradePoints: 17, feedback: 'Muy bien, revisa el punto 3.' });
  await processNotificationOutbox();
  assert.equal(sentInTests.length, 1);
  const [correo] = sentInTests;
  assert.equal(correo.to, ctx.a.student.user.email);
  assert.match(correo.text, /Tienes una nueva calificación en «Tarea calificada»\. Ingresa para verla/);
  assert.doesNotMatch(correo.text, /17 de 20|17\/20|17 puntos|punto 3|Muy bien/);
  // Sin la casilla marcada no hay correo.
  await ctx.a.teacher.patch(`/submissions/${entrega.body.data.id}/grade`, { gradePoints: 18, notify: false });
  await processNotificationOutbox();
  assert.equal(sentInTests.length, 1);
});

test('cambios de fecha avisan salvo que el docente desmarque «Avisar»; sin duplicados', async () => {
  const tarea = await ctx.a.teacher.post(`/courses/${ctx.courseId}/assignments`, { title: 'Tarea con fecha', instructions: 'Hazla.', dueAt: '2027-03-01T18:00:00Z' });
  const id = tarea.body.data.id;
  await ctx.a.teacher.patch(`/assignments/${id}`, { status: 'published' });
  await processNotificationOutbox();
  sentInTests.length = 0;

  await ctx.a.teacher.patch(`/assignments/${id}`, { dueAt: '2027-03-05T18:00:00Z', notify: false });
  assert.equal(await NotificationOutbox.count({ where: { event: 'assignment.due_changed' } }), 0);
  await ctx.a.teacher.patch(`/assignments/${id}`, { dueAt: '2027-03-08T18:00:00Z' });
  // El mismo cambio guardado otra vez no duplica el aviso.
  await ctx.a.teacher.patch(`/assignments/${id}`, { dueAt: '2027-03-08T18:00:00Z' });
  assert.equal(await NotificationOutbox.count({ where: { event: 'assignment.due_changed' } }), 2, 'una fila por estudiante');
  // Solo cambiar el título no avisa.
  await ctx.a.teacher.patch(`/assignments/${id}`, { title: 'Tarea con fecha nueva' });
  await processNotificationOutbox();
  assert.equal(correosPara(ctx.a.student.user.email).length, 1);
  assert.match(correosPara(ctx.a.student.user.email)[0].subject, /Cambió la fecha de entrega/);
});

test('varios cambios cercanos del mismo curso se juntan en un solo correo', async () => {
  process.env.NOTIFY_GROUP_MINUTES = '10';
  try {
    await ctx.a.teacher.post(`/courses/${ctx.courseId}/announcements`, { title: 'Aviso uno', body: 'Primero.' });
    await ctx.a.teacher.post(`/courses/${ctx.courseId}/announcements`, { title: 'Aviso dos', body: 'Segundo.' });
    await ctx.a.teacher.post(`/courses/${ctx.courseId}/materials`, { title: 'Guía', url: 'https://ejemplo.test/guia' });
    // Dentro de la ventana todavía se espera.
    assert.equal((await processNotificationOutbox()).sent, 0);
    const despues = new Date(Date.now() + 11 * 60000);
    clock.now = () => despues;
    const resultado = await processNotificationOutbox({ now: despues });
    assert.equal(resultado.sent, 2, JSON.stringify(resultado));
    const [correo] = correosPara(ctx.a.student.user.email);
    assert.match(correo.subject, /^\[Curso AVI-1\] 3 novedades: nuevo anuncio «Aviso uno» y 2 más$/);
    assert.match(correo.text, /Aviso dos/);
    assert.match(correo.text, /Nuevo material: Guía/);
  } finally {
    process.env.NOTIFY_GROUP_MINUTES = '0';
  }
});

test('las preferencias se respetan: nunca, resumen diario y baja con un clic', async () => {
  await ctx.beto.patch('/me/preferences', { notifyPublications: 'never' });
  await ctx.a.student.patch('/me/preferences', { notifyPublications: 'daily', timeZone: 'America/Costa_Rica' });
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/announcements`, { title: 'Aviso diario', body: 'Texto.' });
  // El corte usado siempre queda en el futuro: después de las 18:00 de Costa Rica se toma el de mañana
  // (los avisos recién creados no están disponibles antes de su hora de creación).
  let corteHoy = corteDiario(new Date(), 'America/Costa_Rica');
  if (corteHoy.getTime() - Date.now() < 5 * 60000) corteHoy = corteDiario(new Date(Date.now() + 86400000), 'America/Costa_Rica');
  const antesDelCorte = new Date(corteHoy.getTime() - 60000);
  const filas = await NotificationOutbox.findAll({ where: { event: 'announcement.published' } });
  for (const fila of filas) { fila.changed('createdAt', true); fila.set('createdAt', new Date(antesDelCorte.getTime() - 60000), { raw: true }); await fila.save({ silent: true }); }
  const primero = await processNotificationOutbox({ now: antesDelCorte });
  assert.equal(primero.skipped, 1, 'Beto no quiere publicaciones');
  assert.equal(sentInTests.length, 0, 'el resumen espera a la hora de corte');
  const corte = new Date(antesDelCorte.getTime() + 2 * 60000);
  await processNotificationOutbox({ now: corte });
  assert.equal(sentInTests.length, 1);
  const [correo] = sentInTests;
  assert.match(correo.subject, /^Resumen diario de MENTOR IA/);

  // Baja con el enlace del correo: un solo uso.
  const token = correo.text.match(/baja-avisos\?token=([A-Za-z0-9_-]+)/)[1];
  const anonimo = await loginAs(ctx.a.student.user.email);
  const baja = await anonimo.post('/notifications/unsubscribe', { token });
  assert.equal(baja.status, 200, JSON.stringify(baja.body));
  assert.equal(baja.body.data.category, 'publications');
  assert.equal((await UserPreference.findByPk(ctx.a.student.user.id)).notifyPublications, 'never');
  assert.equal((await anonimo.post('/notifications/unsubscribe', { token })).status, 422);
  assert.equal((await anonimo.post('/notifications/unsubscribe', { token: 'x'.repeat(43) })).status, 422);
  await ctx.a.student.patch('/me/preferences', { notifyPublications: 'immediate' });
  await ctx.beto.patch('/me/preferences', { notifyPublications: 'immediate' });
});

test('sin correo configurado no falla nada: queda «no configurado»', async () => {
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/announcements`, { title: 'Sin SMTP', body: 'Texto.' });
  const entorno = process.env.NODE_ENV;
  const smtp = process.env.SMTP_HOST;
  process.env.NODE_ENV = 'development';
  delete process.env.SMTP_HOST;
  try {
    const resultado = await processNotificationOutbox();
    assert.equal(resultado.notConfigured, 2);
  } finally {
    process.env.NODE_ENV = entorno;
    if (smtp) process.env.SMTP_HOST = smtp;
  }
  assert.equal(sentInTests.length, 0);
  assert.equal(await NotificationOutbox.count({ where: { status: 'not_configured' } }), 2);
});

test('clases: reprogramar y cancelar avisan; la grabación es una publicación', async () => {
  const sesion = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { title: 'Repaso', startsAt: '2027-04-01T16:00:00Z', meetingUrl: 'https://meet.ejemplo.test/x' });
  const id = sesion.body.data.id;
  await ctx.a.teacher.patch(`/sessions/${id}`, { startsAt: '2027-04-02T16:00:00Z' });
  await ctx.a.teacher.patch(`/sessions/${id}`, { recordingUrl: 'https://video.ejemplo.test/r' });
  await ctx.a.teacher.patch(`/sessions/${id}`, { status: 'cancelled' });
  const eventos = (await NotificationOutbox.findAll({ where: { userId: ctx.a.student.user.id }, order: [['id', 'ASC']] })).map((fila) => fila.event);
  assert.deepEqual(eventos, ['session.scheduled', 'session.rescheduled', 'recording.published', 'session.cancelled']);
  await processNotificationOutbox();
  const [correo] = correosPara(ctx.a.student.user.email);
  assert.match(correo.subject, /4 novedades/);
  assert.match(correo.text, /Clase cancelada: Repaso/);
});

test('reintentos con espera creciente sin duplicar correos', async () => {
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/announcements`, { title: 'Reintento', body: 'Texto.' });
  const original = sentInTests.push;
  let fallos = 0;
  sentInTests.push = () => { fallos += 1; throw Object.assign(new Error('caído'), { code: 'ECONNREFUSED' }); };
  try {
    const resultado = await processNotificationOutbox();
    assert.equal(resultado.failed, 2);
  } finally {
    sentInTests.push = original;
  }
  assert.equal(fallos, 2);
  const fila = await NotificationOutbox.findOne({ where: { userId: ctx.a.student.user.id } });
  assert.equal(fila.status, 'pending');
  assert.equal(fila.attempts, 1);
  assert.equal(fila.lastError, 'ECONNREFUSED');
  assert.ok(fila.availableAt > new Date());
  assert.equal((await processNotificationOutbox()).sent, 0, 'todavía no toca reintentar');
  const luego = new Date(Date.now() + 3 * 60000);
  await processNotificationOutbox({ now: luego });
  assert.equal(correosPara(ctx.a.student.user.email).length, 1);
  await processNotificationOutbox({ now: new Date(Date.now() + 60 * 60000) });
  assert.equal(correosPara(ctx.a.student.user.email).length, 1, 'no se reenvía lo ya enviado');
});

test('trabajo en clase: solo avisa a quien tiene una nota nueva o cambiada', async () => {
  const item = await ctx.a.teacher.post(`/courses/${ctx.courseId}/class-work`, { title: 'Exposición', maxPoints: 10 });
  assert.equal(item.status, 201, JSON.stringify(item.body));
  const ruta = `/class-work/${item.body.data.id}/grades`;
  await ctx.a.teacher.put(ruta, { grades: [{ studentId: ctx.a.student.user.id, points: 8 }, { studentId: ctx.beto.user.id, points: 9 }] });
  await ctx.a.teacher.put(ruta, { grades: [{ studentId: ctx.a.student.user.id, points: 8 }, { studentId: ctx.beto.user.id, points: 7 }] });
  const filas = await NotificationOutbox.findAll({ where: { event: 'grade.classwork' } });
  assert.equal(filas.filter((fila) => fila.userId === ctx.a.student.user.id).length, 1, 'la misma nota guardada otra vez no avisa');
  assert.equal(filas.filter((fila) => fila.userId === ctx.beto.user.id).length, 2);
  await processNotificationOutbox();
  assert.match(correosPara(ctx.beto.user.email)[0].text, /nueva calificación en «Exposición»/);
  assert.doesNotMatch(correosPara(ctx.beto.user.email)[0].text, /\b[79] de 10\b/);
});
