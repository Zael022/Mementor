import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';
import { NotificationOutbox } from '../src/models/index.js';

// Parte E: sedes, edificios y aulas por institución, y clases virtuales, presenciales o híbridas.
const ctx = {};
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const SEDE = { name: 'Sede Central', address: 'Del parque 200 m norte, Puntarenas', latitude: 9.9763, longitude: -84.8384, directions: 'Entra por el portón norte.' };

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.sedes@prueba.test');
  ctx.platform = await loginAs('operador.sedes@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Sedes A');
  ctx.b = await setupInstitution(ctx.platform, 'Sedes B');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'SED-1'));
  ({ courseId: ctx.courseB } = await setupCourse(ctx.b, 'SED-2'));
});

after(closeDatabase);

test('sin sedes la institución sigue en modo virtual (lista vacía)', async () => {
  const lista = await ctx.a.student.get('/campuses');
  assert.equal(lista.status, 200);
  assert.deepEqual(lista.body.data, []);
  assert.equal((await ctx.platform.get('/campuses')).status, 403);
});

test('solo la administración crea y edita sedes, edificios y aulas; coordenadas validadas', async () => {
  assert.equal((await ctx.a.teacher.post('/campuses', SEDE)).status, 403);
  assert.equal((await ctx.a.admin.post('/campuses', { ...SEDE, latitude: 95 })).status, 422);
  assert.equal((await ctx.a.admin.post('/campuses', { ...SEDE, longitude: -200 })).status, 422);
  const sede = await ctx.a.admin.post('/campuses', SEDE);
  assert.equal(sede.status, 201, JSON.stringify(sede.body));
  ctx.campusId = sede.body.data.id;
  assert.equal(sede.body.data.latitude, 9.9763);
  assert.equal((await ctx.a.admin.post('/campuses', SEDE)).status, 409);

  const edificio = await ctx.a.admin.post(`/campuses/${ctx.campusId}/buildings`, { name: 'Edificio B', latitude: 9.977, longitude: -84.838, hasRamp: true, hasElevator: true });
  assert.equal(edificio.status, 201, JSON.stringify(edificio.body));
  ctx.buildingId = edificio.body.data.id;
  assert.equal((await ctx.a.admin.post(`/campuses/${ctx.campusId}/buildings`, { name: 'Sin longitud', latitude: 9.9 })).status, 422);
  const aula = await ctx.a.admin.post(`/campuses/${ctx.campusId}/classrooms`, { name: 'Aula 204', buildingId: ctx.buildingId, floor: '2', directions: 'Segundo piso, a la derecha.' });
  assert.equal(aula.status, 201, JSON.stringify(aula.body));
  ctx.classroomId = aula.body.data.id;

  // Aislamiento por institución.
  assert.equal((await ctx.b.admin.patch(`/campuses/${ctx.campusId}`, { name: 'Robada' })).status, 404);
  assert.equal((await ctx.b.admin.post(`/campuses/${ctx.campusId}/classrooms`, { name: 'Aula X' })).status, 404);
  assert.equal((await ctx.b.student.get('/campuses')).body.data.length, 0);
  const sedeB = await ctx.b.admin.post('/campuses', { ...SEDE, name: 'Sede B' });
  const edificioB = await ctx.b.admin.post(`/campuses/${sedeB.body.data.id}/buildings`, { name: 'Edificio Z' });
  assert.equal((await ctx.a.admin.patch(`/classrooms/${ctx.classroomId}`, { buildingId: edificioB.body.data.id })).status, 422);
  const aulaB = await ctx.b.admin.post(`/campuses/${sedeB.body.data.id}/classrooms`, { name: 'Aula B1' });
  ctx.classroomB = aulaB.body.data.id;

  const vista = await ctx.a.student.get('/campuses');
  assert.equal(vista.body.data[0].buildings[0].accessibility.ramp, true);
  assert.equal(vista.body.data[0].classrooms[0].name, 'Aula 204');
});

test('foto de la entrada: solo imágenes reales y solo para la misma institución', async () => {
  const subir = (persona, buffer, filename = 'entrada.png') => persona.agent.post(`/api/v1/campuses/${ctx.campusId}/photo`).set('x-csrf-token', persona.csrf).attach('photo', buffer, { filename, contentType: 'image/png' });
  assert.equal((await subir(ctx.a.admin, Buffer.from('no es imagen'))).status, 422);
  const foto = await subir(ctx.a.admin, PNG);
  assert.equal(foto.status, 200, JSON.stringify(foto.body));
  assert.ok(foto.body.data.photoUrl);
  const vista = await ctx.a.student.get(`/campuses/${ctx.campusId}/photo`);
  assert.equal(vista.status, 200);
  assert.equal(vista.headers['content-type'], 'image/png');
  assert.equal((await ctx.b.student.get(`/campuses/${ctx.campusId}/photo`)).status, 404);
  assert.equal((await ctx.a.admin.delete(`/campuses/${ctx.campusId}/photo`)).status, 200);
});

test('clase presencial sin enlace y con aula obligatoria; híbrida con ambos; aula de otra institución rechazada', async () => {
  const inicio = new Date(Date.now() + 86400000).toISOString();
  const base = { title: 'Laboratorio', startsAt: inicio, durationMinutes: 60 };
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...base, modality: 'in_person' })).status, 422);
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...base, modality: 'in_person', classroomId: ctx.classroomB })).status, 422);
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...base, modality: 'hybrid', classroomId: ctx.classroomId })).status, 422);
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, base)).status, 422); // virtual sin enlace

  const presencial = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...base, modality: 'in_person', classroomId: ctx.classroomId, meetingUrl: 'https://meet.ejemplo.test/x' });
  assert.equal(presencial.status, 201, JSON.stringify(presencial.body));
  assert.equal(presencial.body.data.meetingUrl, null);
  assert.equal(presencial.body.data.location.label, 'Aula 204 · Edificio B · Sede Central');
  assert.deepEqual(presencial.body.data.location.point, { latitude: 9.977, longitude: -84.838 });
  ctx.sessionId = presencial.body.data.id;
  const hibrida = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { ...base, title: 'Repaso', modality: 'hybrid', classroomId: ctx.classroomId, meetingUrl: 'https://meet.ejemplo.test/h' });
  assert.equal(hibrida.status, 201, JSON.stringify(hibrida.body));
  assert.equal(hibrida.body.data.meetingUrl, 'https://meet.ejemplo.test/h');

  // El estudiante ve el lugar y no recibe enlace de una presencial.
  const lista = await ctx.a.student.get(`/courses/${ctx.courseId}/sessions`);
  const vista = lista.body.data.find((item) => item.id === ctx.sessionId);
  assert.equal(vista.modality, 'in_person');
  assert.equal(vista.location.campus.directions, 'Entra por el portón norte.');
  assert.equal(vista.canJoin, false);
  // El calendario muestra el lugar.
  const desde = new Date().toISOString().slice(0, 10);
  const hasta = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const calendario = await ctx.a.student.get(`/me/calendar?from=${desde}&to=${hasta}`);
  assert.equal(calendario.status, 200, JSON.stringify(calendario.body));
  const item = (calendario.body.data.items ?? calendario.body.data).find((fila) => fila.type === 'session' && fila.id === ctx.sessionId);
  assert.equal(item.place, 'Aula 204 · Edificio B · Sede Central');
});

test('cambiar de aula avisa a los estudiantes; no se borra un lugar con clases próximas', async () => {
  const otra = await ctx.a.admin.post(`/campuses/${ctx.campusId}/classrooms`, { name: 'Aula 101' });
  const antes = await NotificationOutbox.count({ where: { event: 'session.place_changed' } });
  const cambio = await ctx.a.teacher.patch(`/sessions/${ctx.sessionId}`, { classroomId: otra.body.data.id });
  assert.equal(cambio.status, 200, JSON.stringify(cambio.body));
  assert.equal(cambio.body.data.location.classroom.name, 'Aula 101');
  assert.ok(await NotificationOutbox.count({ where: { event: 'session.place_changed' } }) > antes);
  // Pasar a virtual exige enlace y quita el aula.
  assert.equal((await ctx.a.teacher.patch(`/sessions/${ctx.sessionId}`, { modality: 'virtual' })).status, 422);
  const virtual = await ctx.a.teacher.patch(`/sessions/${ctx.sessionId}`, { modality: 'virtual', meetingUrl: 'https://meet.ejemplo.test/v' });
  assert.equal(virtual.body.data.classroomId, null);
  assert.equal(virtual.body.data.location, null);

  assert.equal((await ctx.a.admin.delete(`/classrooms/${ctx.classroomId}`)).status, 409); // la híbrida sigue ahí
  assert.equal((await ctx.a.admin.delete(`/campuses/${ctx.campusId}`)).status, 409);
  assert.equal((await ctx.a.admin.delete(`/classrooms/${otra.body.data.id}`)).status, 200);
});
