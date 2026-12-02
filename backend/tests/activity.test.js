import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';
import { AuditLog, Course, LearningActivityDaily, LessonActivityDaily } from '../src/models/index.js';
import { purgeArchivedActivity } from '../src/services/activityService.js';
import { clock } from '../src/utils/clock.js';

// Parte B: indicadores de dedicación, con datos temporales que se borran al final.
const ctx = {};
const realNow = clock.now;
let ahora = Date.now();
let beat = 0;
const nuevoLatido = () => `latido-${Date.now()}-${beat += 1}`;

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.dedicacion@prueba.test');
  ctx.platform = await loginAs('operador.dedicacion@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Dedicacion A');
  ctx.b = await setupInstitution(ctx.platform, 'Dedicacion B');
  ({ courseId: ctx.courseId, topicId: ctx.topicId } = await setupCourse(ctx.a, 'DED-1'));
  ctx.lessonId = await publishLesson(ctx.a.teacher, ctx.topicId, 'Fracciones', 'Texto.');
  clock.now = () => new Date(ahora);
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

const latir = (persona, cuerpo) => persona.post('/activity/heartbeat', { courseId: ctx.courseId, seconds: 60, beatId: nuevoLatido(), ...cuerpo });

test('el tiempo activo nunca supera el real y los latidos repetidos o inválidos no cuentan', async () => {
  const primero = await latir(ctx.a.student, { lessonId: ctx.lessonId });
  assert.equal(primero.status, 200, JSON.stringify(primero.body));
  assert.equal(primero.body.data.counted, 60);
  // Diez segundos después llega otro «de 60 s»: solo cuentan 10.
  ahora += 10000;
  const id = nuevoLatido();
  assert.equal((await latir(ctx.a.student, { beatId: id })).body.data.counted, 10);
  // El mismo latido repetido no suma.
  ahora += 60000;
  assert.equal((await latir(ctx.a.student, { beatId: id })).body.data.counted, 0);
  // Más de 60 s por latido, segundos negativos o un curso ajeno se rechazan.
  assert.equal((await latir(ctx.a.student, { seconds: 600 })).status, 422);
  assert.equal((await latir(ctx.a.student, { seconds: -5 })).status, 422);
  assert.equal((await ctx.b.student.post('/activity/heartbeat', { courseId: ctx.courseId, seconds: 60, beatId: nuevoLatido() })).status, 404);
  // Un docente no genera actividad.
  assert.equal((await ctx.a.teacher.post('/activity/heartbeat', { courseId: ctx.courseId, seconds: 60, beatId: nuevoLatido() })).status, 403);
  const fila = await LearningActivityDaily.findOne({ where: { courseId: ctx.courseId, studentId: ctx.a.student.user.id } });
  assert.equal(fila.activeSeconds, 70);
  assert.equal((await LessonActivityDaily.findOne({ where: { lessonId: ctx.lessonId } })).activeSeconds, 60);
});

test('el estudiante ve en «Mi actividad» exactamente lo que ve su docente (y la consulta queda en la bitácora)', async () => {
  await ctx.a.student.post(`/lessons/${ctx.lessonId}/complete`, {});
  const mia = await ctx.a.student.get(`/courses/${ctx.courseId}/activity/me`);
  assert.equal(mia.status, 200, JSON.stringify(mia.body));
  assert.equal(mia.body.data.activeTime.weekMinutes, 1);
  assert.equal(mia.body.data.lessons.openedWeek, 1);
  assert.equal(mia.body.data.consistency.activeDaysWeek, 1);
  const docente = await ctx.a.teacher.get(`/courses/${ctx.courseId}/activity/students/${ctx.a.student.user.id}`);
  assert.equal(docente.status, 200, JSON.stringify(docente.body));
  const { student, ...vista } = docente.body.data;
  assert.equal(student.id, ctx.a.student.user.id);
  assert.deepEqual(vista, mia.body.data);
  const registro = await AuditLog.findOne({ where: { action: 'activity.viewed', resourceId: ctx.a.student.user.id } });
  assert.ok(registro);
});

test('permisos: otro curso u otra institución no; admin solo agregados; platform_admin sin acceso', async () => {
  const id = ctx.a.student.user.id;
  assert.equal((await ctx.b.teacher.get(`/courses/${ctx.courseId}/activity/students/${id}`)).status, 404);
  assert.equal((await ctx.a.admin.get(`/courses/${ctx.courseId}/activity/students/${id}`)).status, 403);
  assert.equal((await ctx.a.admin.get(`/courses/${ctx.courseId}/activity`)).status, 403);
  assert.equal((await ctx.a.student.get(`/courses/${ctx.courseId}/activity/students/${id}`)).status, 403);
  assert.equal((await ctx.platform.get(`/courses/${ctx.courseId}/activity`)).status, 403);
  assert.equal((await ctx.platform.get('/institution/activity')).status, 403);
  const agregados = await ctx.a.admin.get('/institution/activity');
  assert.equal(agregados.status, 200, JSON.stringify(agregados.body));
  const fila = agregados.body.data.find((item) => item.course.id === ctx.courseId);
  assert.equal(fila.students, 1);
  assert.equal(fila.activeThisWeek, 1);
  assert.ok(!JSON.stringify(agregados.body).includes(ctx.a.student.user.displayName), 'sin datos individuales');
  assert.equal((await ctx.b.admin.get('/institution/activity')).body.data.some((item) => item.course.id === ctx.courseId), false);
});

test('resumen del curso sin ranking, CSV y alerta de inactividad descriptiva', async () => {
  const resumen = await ctx.a.teacher.get(`/courses/${ctx.courseId}/activity`);
  assert.equal(resumen.status, 200);
  assert.equal(resumen.body.data[0].weekMinutes, 1);
  const csv = await ctx.a.teacher.get(`/courses/${ctx.courseId}/activity.csv`);
  assert.match(csv.text, /Minutos activos/);
  // Diez días después, sin actividad: alerta en lenguaje descriptivo.
  ahora += 10 * 86400000;
  const luego = await ctx.a.teacher.get(`/courses/${ctx.courseId}/activity`);
  assert.deepEqual(luego.body.data[0].alerts.map((alerta) => alerta.code), ['inactive_7_days']);
  assert.match(luego.body.data[0].alerts[0].text, /^Sin actividad de aprendizaje/);
});

test('retención: la actividad se borra al archivar el curso', async () => {
  await Course.update({ status: 'archived' }, { where: { id: ctx.courseId } });
  assert.ok(await purgeArchivedActivity() >= 2);
  assert.equal(await LearningActivityDaily.count({ where: { courseId: ctx.courseId } }), 0);
  assert.equal(await LessonActivityDaily.count({ where: { courseId: ctx.courseId } }), 0);
});
