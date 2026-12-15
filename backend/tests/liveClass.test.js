import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app, closeDatabase, createPlatformAdmin, loginAs, prepareDatabase, request, setupCourse, setupInstitution } from './helpers.js';
import { AuditLog, ClassGuest, FeatureFlag } from '../src/models/index.js';

// Clases en vivo: invitados por enlace (solo ven, escuchan y escriben) y chat con mensajes «sin atender».
const ctx = {};
const CLAVES = { LIVEKIT_URL: 'wss://mentor-pruebas.livekit.test', LIVEKIT_API_KEY: 'APIpruebas', LIVEKIT_API_SECRET: 'secreto-de-prueba-solo-local-123456' };
const enMinutos = (minutos) => new Date(Date.now() + minutos * 60000).toISOString();
const sinClaves = () => { for (const nombre of Object.keys(CLAVES)) delete process.env[nombre]; };
const publico = () => request(app);
const comoInvitado = (acceso) => ({
  get: (ruta) => request(app).get(`/api/v1${ruta}`).set('x-invitado', acceso),
  post: (ruta, cuerpo) => request(app).post(`/api/v1${ruta}`).set('x-invitado', acceso).send(cuerpo),
});

before(async () => {
  await prepareDatabase();
  sinClaves();
  await createPlatformAdmin('operador.envivo@prueba.test');
  ctx.platform = await loginAs('operador.envivo@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'En vivo A');
  ctx.b = await setupInstitution(ctx.platform, 'En vivo B');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'VIV-1'));
  ({ courseId: ctx.cursoAjeno } = await setupCourse(ctx.b, 'VIV-2'));
  const flag = await FeatureFlag.findOne({ where: { flagKey: 'video_livekit', institutionId: null } })
    ?? await FeatureFlag.create({ flagKey: 'video_livekit', enabled: false, institutionId: null });
  await flag.update({ enabled: true });
  Object.assign(process.env, CLAVES);
  const crear = async (datos) => (await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { videoProvider: 'livekit', durationMinutes: 60, ...datos })).body.data;
  ctx.enVivo = await crear({ title: 'Fracciones en vivo', startsAt: enMinutos(-5) });
  ctx.futura = await crear({ title: 'Geometría mañana', startsAt: enMinutos(24 * 60) });
  ctx.pasada = await crear({ title: 'Repaso pasado', startsAt: enMinutos(-300) });
  ctx.externa = (await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { title: 'Con Meet', startsAt: enMinutos(-5), meetingUrl: 'https://reunion.test/sala' })).body.data;
});

after(async () => {
  sinClaves();
  await closeDatabase();
});

test('enlace de invitados: solo el docente del curso lo crea, renueva y desactiva', async () => {
  const ruta = `/sessions/${ctx.enVivo.id}/guest-link`;
  assert.deepEqual((await ctx.a.teacher.get(ruta)).body.data, { enabled: false, token: null });
  assert.equal((await ctx.a.student.post(ruta)).status, 403);
  assert.equal((await ctx.b.teacher.post(ruta)).status, 404);
  // Solo con sala de MENTOR: con Meet o Zoom no hay forma de limitar lo que hace el invitado.
  assert.equal((await ctx.a.teacher.post(`/sessions/${ctx.externa.id}/guest-link`)).body.error.code, 'GUESTS_NEED_ROOM');

  const creado = (await ctx.a.teacher.post(ruta)).body.data;
  assert.equal(creado.enabled, true);
  assert.match(creado.token, /^[A-Za-z0-9_-]{32}$/);
  const renovado = (await ctx.a.teacher.post(ruta)).body.data;
  assert.notEqual(renovado.token, creado.token);
  // El enlace anterior ya no sirve.
  assert.equal((await publico().get(`/api/v1/guest-invitations/${creado.token}`)).status, 404);
  assert.equal((await publico().get(`/api/v1/guest-invitations/${renovado.token}`)).status, 200);

  // El enlace no se filtra a estudiantes en la lista de clases.
  const listaEstudiante = (await ctx.a.student.get(`/courses/${ctx.courseId}/sessions`)).body.data;
  assert.ok(listaEstudiante.every((sesion) => !('guestLinkEnabled' in sesion)));
  const listaDocente = (await ctx.a.teacher.get(`/courses/${ctx.courseId}/sessions`)).body.data;
  assert.equal(listaDocente.find((sesion) => sesion.id === ctx.enVivo.id).guestLinkEnabled, true);

  const acciones = (await AuditLog.findAll({ where: { resourceType: 'class_session', resourceId: ctx.enVivo.id } })).map((fila) => fila.action);
  assert.ok(acciones.includes('session.guest_link_created') && acciones.includes('session.guest_link_renewed'));
  ctx.token = renovado.token;
});

test('invitado: ve solo lo básico, entra sin cuenta y su token de LiveKit no publica audio ni video', async () => {
  const info = await publico().get(`/api/v1/guest-invitations/${ctx.token}`);
  assert.deepEqual(Object.keys(info.body.data).sort(), ['canJoin', 'courseTitle', 'opensAt', 'session']);
  assert.equal(info.body.data.session.title, 'Fracciones en vivo');
  assert.equal(info.body.data.canJoin, true);
  assert.equal(info.headers['cache-control'], 'no-store');
  assert.equal((await publico().get('/api/v1/guest-invitations/no-existe')).status, 404);

  const ruta = `/api/v1/guest-invitations/${ctx.token}/join`;
  assert.equal((await publico().post(ruta).send({ name: ' ' })).status, 422);
  const entrada = await publico().post(ruta).send({ name: 'Laura\n Rojas' });
  assert.equal(entrada.status, 200);
  const datos = entrada.body.data;
  assert.equal(datos.guest.name, 'Laura Rojas');
  assert.equal(datos.provider, 'livekit');
  const claims = jwt.verify(datos.token, CLAVES.LIVEKIT_API_SECRET, { algorithms: ['HS256'] });
  assert.equal(claims.sub, `g${datos.guest.id}`);
  assert.equal(claims.video.room, `mentor-clase-${ctx.enVivo.id}`);
  assert.equal(claims.video.canPublish, false);
  assert.equal(claims.video.canPublishData, true);
  assert.equal(claims.video.canSubscribe, true);
  assert.equal(claims.video.roomAdmin, undefined);
  assert.equal(JSON.parse(claims.metadata).rol, 'invitado');
  // Solo se guarda la huella del acceso, nunca el acceso.
  const guardado = await ClassGuest.findByPk(datos.guest.id);
  assert.notEqual(guardado.accessHash, datos.guestAccess);

  // Volver a entrar desde el mismo navegador conserva la identidad.
  const otraVez = await publico().post(ruta).set('x-invitado', datos.guestAccess).send({ name: 'Laura Rojas' });
  assert.equal(otraVez.body.data.guest.id, datos.guest.id);
  ctx.invitado = comoInvitado(datos.guestAccess);
  ctx.invitadoId = datos.guest.id;

  // El acceso de invitado no abre nada más de la plataforma.
  assert.equal((await ctx.invitado.get(`/sessions/${ctx.enVivo.id}/chat`)).status, 401);
  assert.equal((await ctx.invitado.get(`/courses/${ctx.courseId}/sessions`)).status, 401);

  // Fuera del horario no se entra.
  const futuro = (await ctx.a.teacher.post(`/sessions/${ctx.futura.id}/guest-link`)).body.data.token;
  assert.equal((await publico().get(`/api/v1/guest-invitations/${futuro}`)).body.data.canJoin, false);
  assert.equal((await publico().post(`/api/v1/guest-invitations/${futuro}/join`).send({ name: 'Temprano' })).body.error.code, 'SESSION_NOT_OPEN');
});

test('chat: docente, estudiantes e invitados escriben; el docente ve y atiende lo pendiente', async () => {
  const ruta = `/sessions/${ctx.enVivo.id}/chat`;
  assert.equal((await ctx.a.teacher.post(ruta, { body: 'Bienvenidos, escriban sus dudas.' })).status, 201);
  const pregunta = await ctx.invitado.post('/guest-access/chat', { body: '¿Se simplifican igual?' });
  assert.equal(pregunta.status, 201);
  assert.equal(pregunta.body.data.authorRole, 'invitado');
  assert.equal(pregunta.body.data.mine, true);
  const delEstudiante = await ctx.a.student.post(ruta, { body: 'No se escucha bien.' });
  assert.equal(delEstudiante.body.data.authorRole, 'estudiante');
  assert.equal((await ctx.a.student.post(ruta, { body: 'x'.repeat(1001) })).status, 422);

  // Otra institución no ve ni escribe.
  assert.equal((await ctx.b.student.get(ruta)).status, 404);
  assert.equal((await ctx.b.teacher.post(ruta, { body: 'Intruso' })).status, 404);

  // El estudiante y el invitado leen sin la marca de pendiente.
  const paraInvitado = (await ctx.invitado.get('/guest-access/chat')).body.data;
  assert.equal(paraInvitado.messages.length, 3);
  assert.ok(paraInvitado.messages.every((mensaje) => !('pending' in mensaje)));
  assert.equal((await ctx.a.student.get(ruta)).body.data.messages.length, 3);

  // El docente ve qué falta atender: sus propios mensajes nunca quedan pendientes.
  const paraDocente = (await ctx.a.teacher.get(ruta)).body.data.messages;
  assert.deepEqual(paraDocente.map((mensaje) => mensaje.pending), [false, true, true]);
  const nuevos = (await ctx.a.teacher.get(`${ruta}?after=${paraDocente[1].id}`)).body.data.messages;
  assert.deepEqual(nuevos.map((mensaje) => mensaje.body), ['No se escucha bien.']);
  let tarjeta = (await ctx.a.teacher.get(`/courses/${ctx.courseId}/sessions`)).body.data.find((sesion) => sesion.id === ctx.enVivo.id);
  assert.equal(tarjeta.chatPending, 2);
  assert.equal(tarjeta.guestCount, 1);

  assert.equal((await ctx.a.student.post(`${ruta}/attended`, { all: true })).status, 403);
  assert.equal((await ctx.a.teacher.post(`${ruta}/attended`, { messageId: pregunta.body.data.id })).body.data.attended, 1);
  tarjeta = (await ctx.a.teacher.get(`/courses/${ctx.courseId}/sessions`)).body.data.find((sesion) => sesion.id === ctx.enVivo.id);
  assert.equal(tarjeta.chatPending, 1);
  assert.equal((await ctx.a.teacher.post(`${ruta}/attended`, { all: true })).body.data.attended, 1);
  assert.ok((await ctx.a.teacher.get(ruta)).body.data.messages.every((mensaje) => !mensaje.pending));

  // Clase terminada hace horas: el chat queda para leer, pero no se escribe.
  const pasado = await ctx.a.teacher.post(`/sessions/${ctx.pasada.id}/chat`, { body: 'Tarde' });
  assert.equal(pasado.body.error.code, 'CHAT_CLOSED');
  assert.equal((await ctx.a.teacher.get(`/sessions/${ctx.pasada.id}/chat`)).body.data.open, false);
});

test('el docente saca a un invitado o desactiva el enlace y el acceso deja de servir', async () => {
  // La asistencia incluye a las personas invitadas.
  const asistencia = (await ctx.a.teacher.get(`/sessions/${ctx.enVivo.id}/attendance`)).body.data;
  assert.deepEqual(asistencia.guests.map((fila) => fila.name), ['Laura Rojas']);

  const segunda = await publico().post(`/api/v1/guest-invitations/${ctx.token}/join`).send({ name: 'Pedro Solís' });
  const pedro = comoInvitado(segunda.body.data.guestAccess);
  assert.equal((await pedro.get('/guest-access/chat')).status, 200);
  const sacado = await ctx.a.teacher.delete(`/sessions/${ctx.enVivo.id}/guests/${segunda.body.data.guest.id}`);
  assert.equal(sacado.body.data.removed, true);
  assert.equal((await pedro.get('/guest-access/chat')).status, 401);
  assert.equal((await pedro.post('/guest-access/chat', { body: 'Sigo aquí' })).status, 401);
  // Con el mismo acceso no vuelve a entrar.
  const reintento = await publico().post(`/api/v1/guest-invitations/${ctx.token}/join`).set('x-invitado', segunda.body.data.guestAccess).send({ name: 'Pedro Solís' });
  assert.equal(reintento.status, 403);
  assert.equal(reintento.body.error.code, 'GUEST_REMOVED');
  assert.equal((await ctx.b.teacher.delete(`/sessions/${ctx.enVivo.id}/guests/${segunda.body.data.guest.id}`)).status, 404);

  assert.equal((await ctx.a.teacher.delete(`/sessions/${ctx.enVivo.id}/guest-link`)).body.data.enabled, false);
  assert.equal((await ctx.invitado.post('/guest-access/chat', { body: '¿Hola?' })).status, 401);
  assert.equal((await publico().post(`/api/v1/guest-invitations/${ctx.token}/join`).send({ name: 'Tarde' })).status, 404);
});
