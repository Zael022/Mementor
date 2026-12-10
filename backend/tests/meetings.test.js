import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';
import { FeatureFlag } from '../src/models/index.js';

// Fase 6: apuntes privados por clase (15), historial de reuniones (20) y sala propia con LiveKit (14).
const ctx = {};
const CLAVES = { LIVEKIT_URL: 'wss://mentor-pruebas.livekit.test', LIVEKIT_API_KEY: 'APIpruebas', LIVEKIT_API_SECRET: 'secreto-de-prueba-solo-local-123456' };
const enMinutos = (minutos) => new Date(Date.now() + minutos * 60000).toISOString();
const sinClaves = () => { for (const nombre of Object.keys(CLAVES)) delete process.env[nombre]; };

before(async () => {
  await prepareDatabase();
  sinClaves();
  await createPlatformAdmin('operador.reuniones@prueba.test');
  ctx.platform = await loginAs('operador.reuniones@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Reuniones A');
  ctx.b = await setupInstitution(ctx.platform, 'Reuniones B');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'REU-1'));
  ({ courseId: ctx.cursoAjeno } = await setupCourse(ctx.b, 'REU-2'));
  const crear = async (datos) => (await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { meetingUrl: 'https://reunion.test/sala', ...datos })).body.data;
  ctx.pasada = await crear({ title: 'Repaso de fracciones', startsAt: enMinutos(-180), durationMinutes: 60 });
  ctx.enVivo = await crear({ title: 'Clase en vivo', startsAt: enMinutos(-5), durationMinutes: 60 });
  ctx.futura = await crear({ title: 'Geometría', startsAt: enMinutos(24 * 60), durationMinutes: 45 });
  ctx.ajena = (await ctx.b.teacher.post(`/courses/${ctx.cursoAjeno}/sessions`, { title: 'Ajena', startsAt: enMinutos(-120), meetingUrl: 'https://reunion.test/b' })).body.data;
});

after(async () => {
  sinClaves();
  await closeDatabase();
});

test('apuntes de clase: solo los ve y cambia quien los escribe, ni la administración', async () => {
  const estudiante = ctx.a.student;
  assert.equal((await estudiante.get(`/sessions/${ctx.pasada.id}/my-note`)).body.data, null);
  const guardado = await estudiante.put(`/sessions/${ctx.pasada.id}/my-note`, { body: 'El denominador nunca es cero.' });
  assert.equal(guardado.status, 200);
  assert.equal(guardado.body.data.title, 'Clase: Repaso de fracciones');
  // Volver a guardar actualiza el mismo apunte (uno por persona y clase).
  const otraVez = await estudiante.put(`/sessions/${ctx.pasada.id}/my-note`, { body: 'Repasar equivalentes.' });
  assert.equal(otraVez.body.data.id, guardado.body.data.id);

  // El docente y la administración de la misma institución no ven el apunte del estudiante.
  assert.equal((await ctx.a.teacher.get(`/sessions/${ctx.pasada.id}/my-note`)).body.data, null);
  assert.equal((await ctx.a.admin.get(`/sessions/${ctx.pasada.id}/my-note`)).body.data, null);
  await ctx.a.teacher.put(`/sessions/${ctx.pasada.id}/my-note`, { body: 'Nota del docente: reforzar el tema.' });
  assert.equal((await estudiante.get(`/sessions/${ctx.pasada.id}/my-note`)).body.data.body, 'Repasar equivalentes.');

  // Otra institución ni siquiera ve la clase.
  assert.equal((await ctx.b.student.get(`/sessions/${ctx.pasada.id}/my-note`)).status, 404);
  assert.equal((await ctx.b.student.put(`/sessions/${ctx.pasada.id}/my-note`, { body: 'Intruso' })).status, 404);
  assert.equal((await estudiante.put(`/sessions/${ctx.pasada.id}/my-note`, { body: '   ' })).status, 422);

  // El apunte también aparece en «Mi espacio», ligado a su clase.
  const apuntes = (await estudiante.get('/me/notes')).body.data;
  assert.equal(apuntes.find((nota) => nota.id === guardado.body.data.id).sessionId, ctx.pasada.id);

  assert.equal((await estudiante.delete(`/sessions/${ctx.pasada.id}/my-note`)).status, 204);
  assert.equal((await estudiante.delete(`/sessions/${ctx.pasada.id}/my-note`)).status, 404);
  assert.equal((await ctx.a.teacher.get(`/sessions/${ctx.pasada.id}/my-note`)).body.data.body, 'Nota del docente: reforzar el tema.');
});

test('historial: clases de mis cursos con filtros, sin enlaces ni clases ajenas', async () => {
  const estudiante = ctx.a.student;
  await estudiante.put(`/sessions/${ctx.enVivo.id}/my-note`, { body: 'Tomé apuntes en vivo.' });
  const todas = (await estudiante.get('/me/meetings')).body.data;
  const titulos = todas.sessions.map((sesion) => sesion.title);
  assert.deepEqual(titulos, ['Geometría', 'Clase en vivo', 'Repaso de fracciones']);
  assert.ok(!titulos.includes('Ajena'));
  assert.ok(todas.sessions.every((sesion) => !('meetingUrl' in sesion)));
  assert.equal(todas.videoAvailable, undefined);

  const pasadas = (await estudiante.get('/me/meetings?when=past')).body.data.sessions;
  assert.deepEqual(pasadas.map((sesion) => sesion.title), ['Repaso de fracciones']);
  const proximas = (await estudiante.get('/me/meetings?when=upcoming')).body.data.sessions;
  assert.deepEqual(proximas.map((sesion) => sesion.title), ['Clase en vivo', 'Geometría']);
  const conApuntes = (await estudiante.get('/me/meetings?withNotes=true')).body.data.sessions;
  assert.deepEqual(conApuntes.map((sesion) => sesion.title), ['Clase en vivo']);
  assert.equal(conApuntes[0].hasNote, true);
  assert.deepEqual((await estudiante.get('/me/meetings?q=geometria')).body.data.sessions.map((sesion) => sesion.title), ['Geometría']);
  // Un curso ajeno en el filtro no devuelve nada.
  assert.deepEqual((await estudiante.get(`/me/meetings?courseId=${ctx.cursoAjeno}`)).body.data.sessions, []);
  assert.equal((await estudiante.get('/me/meetings?when=ayer')).status, 422);

  // El docente ve las suyas con el conteo de asistencia; la administración, las de su institución.
  const docente = (await ctx.a.teacher.get('/me/meetings')).body.data;
  assert.equal(docente.sessions.length, 3);
  assert.equal(typeof docente.sessions[0].attendanceCount, 'number');
  assert.equal(docente.videoAvailable, false);
  assert.equal((await ctx.a.admin.get('/me/meetings')).body.data.sessions.length, 3);
});

test('sala propia con LiveKit: apagada por defecto; con flag y claves, token limitado a la sala', async () => {
  const datos = { title: 'Clase con sala propia', startsAt: enMinutos(-2), durationMinutes: 50, videoProvider: 'livekit' };
  // Sin flag no se puede elegir la sala propia.
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, datos)).status, 403);
  const flag = await FeatureFlag.findOne({ where: { flagKey: 'video_livekit', institutionId: null } })
    ?? await FeatureFlag.create({ flagKey: 'video_livekit', enabled: false, institutionId: null });
  await flag.update({ enabled: true });
  // Con flag pero sin claves en el servidor: error claro, nada simulado.
  const sinConfig = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, datos);
  assert.equal(sinConfig.status, 503);
  assert.equal(sinConfig.body.error.code, 'VIDEO_NOT_CONFIGURED');

  Object.assign(process.env, CLAVES);
  assert.equal((await ctx.a.teacher.get('/me/meetings')).body.data.videoAvailable, true);
  const creada = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, datos);
  assert.equal(creada.status, 201);
  assert.equal(creada.body.data.videoProvider, 'livekit');
  assert.equal(creada.body.data.meetingUrl, null);
  const id = creada.body.data.id;

  const entrada = await ctx.a.student.post(`/sessions/${id}/join`);
  assert.equal(entrada.status, 200);
  assert.equal(entrada.body.data.provider, 'livekit');
  assert.equal(entrada.body.data.serverUrl, CLAVES.LIVEKIT_URL);
  assert.equal(entrada.body.data.attendanceRecorded, true);
  assert.ok(!JSON.stringify(entrada.body).includes(CLAVES.LIVEKIT_API_SECRET));
  const claims = jwt.verify(entrada.body.data.token, CLAVES.LIVEKIT_API_SECRET, { algorithms: ['HS256'] });
  assert.equal(claims.iss, CLAVES.LIVEKIT_API_KEY);
  assert.equal(claims.sub, `u${ctx.a.student.user.id}`);
  assert.equal(claims.video.room, `mentor-clase-${id}`);
  assert.equal(claims.video.roomAdmin, undefined);
  assert.ok(!JSON.stringify(claims).includes('@'));
  assert.ok(claims.exp - claims.iat <= 6 * 3600);

  const moderador = jwt.decode((await ctx.a.teacher.post(`/sessions/${id}/join`)).body.data.token);
  assert.equal(moderador.video.roomAdmin, true);
  // Otra institución no entra; una clase futura todavía no abre.
  assert.equal((await ctx.b.student.post(`/sessions/${id}/join`)).status, 404);
  const futura = (await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...datos, startsAt: enMinutos(120) })).body.data;
  assert.equal((await ctx.a.student.post(`/sessions/${futura.id}/join`)).status, 409);

  // Volver al enlace externo exige el enlace; con él, la clase deja la sala propia.
  assert.equal((await ctx.a.teacher.patch(`/sessions/${futura.id}`, { videoProvider: 'external' })).status, 422);
  const externa = await ctx.a.teacher.patch(`/sessions/${futura.id}`, { videoProvider: 'external', meetingUrl: 'https://reunion.test/otra' });
  assert.equal(externa.body.data.videoProvider, 'external');

  // Si la plataforma apaga la flag, la sala deja de entregar tokens.
  await flag.update({ enabled: false });
  assert.equal((await ctx.a.student.post(`/sessions/${id}/join`)).status, 403);
  sinClaves();
});
