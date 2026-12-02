import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';
import { AttendanceJustification, AttendanceRecord, AuditLog, SessionAttendance } from '../src/models/index.js';
import { fechaLimite, resumir } from '../src/services/attendanceService.js';
import { clock } from '../src/utils/clock.js';

// Parte I: pase de lista, justificaciones con comprobante y totales, con datos temporales que se borran al final.
const ctx = {};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const realNow = clock.now;

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.asistencia@prueba.test');
  const platform = await loginAs('operador.asistencia@prueba.test');
  ctx.a = await setupInstitution(platform, 'Asistencia A');
  ctx.b = await setupInstitution(platform, 'Asistencia B');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'ASI-1'));
  ctx.beto = await ctx.a.invite(ctx.a.admin, '/users', { email: 'beto.asistencia@prueba.test', displayName: 'Beto Asistencia', role: 'student' });
  await ctx.a.teacher.post(`/courses/${ctx.courseId}/enrollments`, { studentId: ctx.beto.user.id });
  const hace = new Date(Date.now() - 2 * 3600000);
  const sesion = await ctx.a.teacher.post(`/courses/${ctx.courseId}/sessions`, { title: 'Clase del martes', startsAt: hace.toISOString(), meetingUrl: 'https://meet.ejemplo.test/a' });
  ctx.sessionId = sesion.body.data.id;
  // Ana entró a tiempo y Beto 25 minutos tarde (solo sugerencias).
  await SessionAttendance.create({ sessionId: ctx.sessionId, studentId: ctx.a.student.user.id, joinedAt: new Date(hace.getTime() + 2 * 60000) });
  await SessionAttendance.create({ sessionId: ctx.sessionId, studentId: ctx.beto.user.id, joinedAt: new Date(hace.getTime() + 25 * 60000) });
});

after(async () => {
  clock.now = realNow;
  await closeDatabase();
});

const subir = (persona, recordId, { reason = 'Cita médica con comprobante.', buffer = PDF, filename = 'dictamen.pdf', contentType = 'application/pdf' } = {}) => persona.agent
  .post(`/api/v1/attendance/${recordId}/justifications`).set('x-csrf-token', persona.csrf).field('reason', reason).attach('file', buffer, { filename, contentType });

test('el plazo cuenta días hábiles y los totales no cuentan lo justificado', () => {
  assert.equal(fechaLimite('2026-12-04', 5), '2026-12-11'); // viernes + 5 hábiles
  assert.equal(fechaLimite('2026-12-07', 1), '2026-12-08');
  const totales = resumir([
    { effectiveStatus: 'present' }, { effectiveStatus: 'late' }, { effectiveStatus: 'absent', justifications: [{ status: 'rejected' }] },
    { effectiveStatus: 'justified_pending' }, { effectiveStatus: 'justified' },
  ]);
  assert.deepEqual({ ...totales }, { classes: 5, present: 1, late: 1, absent: 1, justified: 2, inReview: 1, rejected: 1, attendancePct: 80 });
});

test('la lista sugiere desde el enlace de la clase pero no guarda nada sola', async () => {
  const lista = await ctx.a.teacher.get(`/courses/${ctx.courseId}/attendance/roll?sessionId=${ctx.sessionId}`);
  assert.equal(lista.status, 200, JSON.stringify(lista.body));
  const porNombre = Object.fromEntries(lista.body.data.students.map((item) => [item.displayName, item]));
  assert.equal(porNombre['Estudiante Asistencia A'].suggestion.status, 'present');
  assert.equal(porNombre['Beto Asistencia'].suggestion.status, 'late');
  assert.ok(porNombre['Beto Asistencia'].suggestion.lateMinutes >= 24);
  assert.equal(porNombre['Beto Asistencia'].record, null);
  assert.equal(await AttendanceRecord.count(), 0);
});

test('solo el docente del curso pasa lista; un registro por estudiante y clase, con auditoría', async () => {
  const cuerpo = { sessionId: ctx.sessionId, entries: [{ studentId: ctx.a.student.user.id, status: 'absent' }, { studentId: ctx.beto.user.id, status: 'late', lateMinutes: 25 }] };
  assert.equal((await ctx.a.student.put(`/courses/${ctx.courseId}/attendance/roll`, cuerpo)).status, 403);
  assert.equal((await ctx.a.admin.put(`/courses/${ctx.courseId}/attendance/roll`, cuerpo)).status, 403);
  assert.equal((await ctx.b.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, cuerpo)).status, 404);
  const guardado = await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, cuerpo);
  assert.equal(guardado.status, 200, JSON.stringify(guardado.body));
  // Corregir no duplica: sigue habiendo un registro por persona.
  await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, { ...cuerpo, entries: [cuerpo.entries[0], { studentId: ctx.beto.user.id, status: 'present' }] });
  assert.equal(await AttendanceRecord.count({ where: { courseId: ctx.courseId } }), 2);
  const cambio = await AuditLog.findOne({ where: { action: 'attendance.updated' } });
  assert.equal(cambio.metadataJson.from.status, 'late');
  assert.equal(cambio.metadataJson.to.status, 'present');
  // Duplicados en el mismo envío y personas no matriculadas se rechazan.
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, { sessionId: ctx.sessionId, entries: [cuerpo.entries[0], cuerpo.entries[0]] })).status, 422);
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, { sessionId: ctx.sessionId, entries: [{ studentId: ctx.b.student.user.id, status: 'present' }] })).status, 422);
  // Pase de lista por fecha cuando no hay clase programada.
  const porFecha = await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, { date: '2026-11-30', entries: [{ studentId: ctx.a.student.user.id, status: 'present' }] });
  assert.equal(porFecha.status, 200, JSON.stringify(porFecha.body));
});

test('justificar: deja de contar al instante; rechazo con motivo vuelve a contar; un solo reenvío; aceptación definitiva', async () => {
  const mia = await ctx.a.student.get(`/courses/${ctx.courseId}/attendance`);
  assert.equal(mia.status, 200);
  const ausencia = mia.body.data.records.find((item) => item.status === 'absent');
  assert.ok(ausencia.canJustify);
  assert.equal(mia.body.data.summary.absent, 1);

  // Beto no puede justificar la de Ana; un archivo falso se rechaza.
  assert.equal((await subir(ctx.beto, ausencia.id)).status, 404);
  assert.equal((await subir(ctx.a.student, ausencia.id, { buffer: Buffer.from('no soy un pdf'), filename: 'falso.pdf' })).status, 422);
  assert.equal((await subir(ctx.a.student, ausencia.id, { buffer: Buffer.from('<svg/>'), filename: 'x.svg', contentType: 'image/svg+xml' })).status, 422);

  const enviada = await subir(ctx.a.student, ausencia.id);
  assert.equal(enviada.status, 201, JSON.stringify(enviada.body));
  let ahora = await ctx.a.student.get(`/courses/${ctx.courseId}/attendance`);
  assert.equal(ahora.body.data.summary.absent, 0);
  assert.equal(ahora.body.data.summary.inReview, 1);
  assert.equal((await subir(ctx.a.student, ausencia.id)).status, 409, 'ya hay una en revisión');

  // El comprobante: el estudiante y el docente lo ven; otro estudiante y la administración no.
  const id = enviada.body.data.id;
  const comprobante = await ctx.a.teacher.get(`/justifications/${id}/proof`);
  assert.equal(comprobante.status, 200);
  assert.match(comprobante.headers['content-disposition'], /^inline/);
  assert.equal(comprobante.headers['cache-control'], 'private, no-store');
  assert.equal((await ctx.a.student.get(`/justifications/${id}/proof`)).status, 200);
  assert.equal((await ctx.beto.get(`/justifications/${id}/proof`)).status, 404);
  assert.equal((await ctx.a.admin.get(`/justifications/${id}/proof`)).status, 404);

  // Rechazo: exige motivo y la ausencia vuelve a contar con el motivo visible.
  assert.equal((await ctx.a.teacher.post(`/justifications/${id}/review`, { decision: 'reject' })).status, 422);
  const rechazo = await ctx.a.teacher.post(`/justifications/${id}/review`, { decision: 'reject', reason: 'El comprobante es de otra fecha.' });
  assert.equal(rechazo.status, 200, JSON.stringify(rechazo.body));
  ahora = await ctx.a.student.get(`/courses/${ctx.courseId}/attendance`);
  const registro = ahora.body.data.records.find((item) => item.id === ausencia.id);
  assert.equal(registro.effectiveStatus, 'absent');
  assert.equal(registro.justifications[0].rejectionReason, 'El comprobante es de otra fecha.');
  assert.ok(registro.justifications[0].reviewedAt);
  assert.equal(ahora.body.data.summary.rejected, 1);
  assert.ok(registro.canJustify, 'queda un reenvío');

  // Reenvío permitido una vez; la aceptación es definitiva.
  const segunda = await subir(ctx.a.student, ausencia.id, { reason: 'Adjunto el comprobante correcto.' });
  assert.equal(segunda.status, 201);
  assert.equal((await ctx.a.teacher.post(`/justifications/${segunda.body.data.id}/review`, { decision: 'accept' })).status, 200);
  assert.equal((await ctx.a.teacher.post(`/justifications/${segunda.body.data.id}/review`, { decision: 'reject', reason: 'Cambio de opinión.' })).status, 409);
  ahora = await ctx.a.student.get(`/courses/${ctx.courseId}/attendance`);
  assert.equal(ahora.body.data.records.find((item) => item.id === ausencia.id).effectiveStatus, 'justified');
  assert.equal(ahora.body.data.records.find((item) => item.id === ausencia.id).canJustify, false);
  assert.ok(await AuditLog.findOne({ where: { action: 'attendance.justification_accepted' } }));
});

test('fuera de plazo no se puede justificar', async () => {
  await ctx.a.teacher.put(`/courses/${ctx.courseId}/attendance/roll`, { date: '2026-01-05', entries: [{ studentId: ctx.beto.user.id, status: 'absent' }] });
  const registro = await AttendanceRecord.findOne({ where: { rollKey: 'd:2026-01-05', studentId: ctx.beto.user.id } });
  const lista = await ctx.beto.get(`/courses/${ctx.courseId}/attendance`);
  assert.equal(lista.body.data.records.find((item) => item.id === registro.id).canJustify, false);
  const tarde = await subir(ctx.beto, registro.id);
  assert.equal(tarde.status, 409);
  assert.match(tarde.body.error.message, /plazo/);
  assert.equal(await AttendanceJustification.count({ where: { recordId: registro.id } }), 0);
});

test('el docente ve totales por estudiante, la bandeja filtrada y el CSV', async () => {
  const resumen = await ctx.a.teacher.get(`/courses/${ctx.courseId}/attendance`);
  assert.equal(resumen.status, 200);
  const ana = resumen.body.data.students.find((item) => item.studentId === ctx.a.student.user.id);
  assert.equal(ana.summary.justified, 1);
  assert.equal(ana.summary.absent, 0);
  const bandeja = await ctx.a.teacher.get(`/courses/${ctx.courseId}/justifications?status=rejected`);
  assert.equal(bandeja.body.data.length, 1);
  assert.equal(bandeja.body.data[0].studentName, 'Estudiante Asistencia A');
  const csv = await ctx.a.teacher.get(`/courses/${ctx.courseId}/attendance.csv?from=2026-01-01`);
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, /Estado que cuenta/);
  assert.match(csv.text, /Justificada/);
  // Otra institución no ve nada del curso.
  assert.equal((await ctx.b.teacher.get(`/courses/${ctx.courseId}/attendance`)).status, 404);
  assert.equal((await ctx.b.student.get(`/courses/${ctx.courseId}/attendance`)).status, 404);
  // El estudiante solo ve lo suyo.
  const beto = await ctx.beto.get(`/courses/${ctx.courseId}/attendance`);
  assert.ok(beto.body.data.records.every((item) => item.studentId === ctx.beto.user.id));
  assert.equal(beto.body.data.students, undefined);
});

test('la administración define el plazo para justificar', async () => {
  assert.equal((await ctx.a.teacher.patch('/institution/attendance-settings', { justificationDays: 10 })).status, 403);
  const cambio = await ctx.a.admin.patch('/institution/attendance-settings', { justificationDays: 10 });
  assert.equal(cambio.status, 200, JSON.stringify(cambio.body));
  assert.equal((await ctx.a.student.get('/institution/attendance-settings')).body.data.justificationDays, 10);
  assert.equal((await ctx.b.student.get('/institution/attendance-settings')).body.data.justificationDays, 5);
  assert.equal((await ctx.a.admin.patch('/institution/attendance-settings', { justificationDays: 0 })).status, 422);
});
