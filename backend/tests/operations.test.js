import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';

// Fase 4a: flags, salud, soporte, hallazgos, periodos y grupos, importación CSV, analítica e informes.
const ctx = {};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.fase4@prueba.test');
  ctx.platform = await loginAs('operador.fase4@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Fase4 A');
  ctx.b = await setupInstitution(ctx.platform, 'Fase4 B');
  ctx.curso = await setupCourse(ctx.a, 'F4-1');
  ctx.auditor = await ctx.a.invite(ctx.a.admin, '/users', { email: 'auditoria.fase4@prueba.test', displayName: 'Auditoría Fase4', role: 'auditor' });
});

after(closeDatabase);

test('flags: global, excepción por institución, valores efectivos e historial', async () => {
  assert.equal((await ctx.a.admin.put('/platform/flags/pomodoro', { enabled: true })).status, 403);
  assert.equal((await ctx.platform.put('/platform/flags/Pomodoro Malo', { enabled: true })).status, 422);
  const global = await ctx.platform.put('/platform/flags/pomodoro', { enabled: true, description: 'Temporizador de estudio' });
  assert.equal(global.status, 200, JSON.stringify(global.body));
  // Sin flag global no hay excepción.
  assert.equal((await ctx.platform.put('/platform/flags/otra_cosa', { enabled: true, institutionId: ctx.b.institutionId })).status, 422);
  assert.equal((await ctx.platform.put('/platform/flags/pomodoro', { enabled: false, institutionId: ctx.b.institutionId })).status, 200);
  assert.equal((await ctx.a.student.get('/me/flags')).body.data.pomodoro, true);
  assert.equal((await ctx.b.student.get('/me/flags')).body.data.pomodoro, false);
  const lista = await ctx.platform.get('/platform/flags');
  assert.equal(lista.body.data[0].overrides.length, 1);
  assert.equal((await ctx.platform.delete(`/platform/flags/pomodoro/institutions/${ctx.b.institutionId}`)).status, 200);
  assert.equal((await ctx.b.student.get('/me/flags')).body.data.pomodoro, true);
  const historial = await ctx.platform.get('/audit-logs?action=feature_flag.&limit=50');
  assert.ok(historial.body.data.some((fila) => fila.action === 'feature_flag.changed'));
  assert.ok(historial.body.data.some((fila) => fila.action === 'feature_flag.override_removed'));
});

test('salud del sistema: servicios con estado y sin claves; solo la plataforma', async () => {
  const res = await ctx.platform.get('/platform/health');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const claves = res.body.data.services.map((s) => s.key);
  assert.deepEqual(claves, ['api', 'database', 'ai', 'retrieval', 'files', 'mail']);
  assert.equal(res.body.data.services.find((s) => s.key === 'database').status, 'ok');
  assert.ok(res.body.data.services.every((s) => ['ok', 'degraded', 'down', 'unknown'].includes(s.status)));
  assert.doesNotMatch(JSON.stringify(res.body), /sk-|apiKey|password/i);
  assert.equal((await ctx.a.admin.get('/platform/health')).status, 403);
});

test('soporte: conversación, notas internas, responsable, escalado y aislamiento', async () => {
  const abierto = await ctx.a.student.post('/support/tickets', { subject: 'No puedo entrar', body: 'Me sale un error al abrir la clase.', category: 'access' });
  assert.equal(abierto.status, 201, JSON.stringify(abierto.body));
  const id = abierto.body.data.id;
  assert.equal((await ctx.a.teacher.get(`/support/tickets/${id}`)).status, 404);
  assert.equal((await ctx.b.admin.get(`/support/tickets/${id}`)).status, 404);
  assert.equal((await ctx.a.student.get('/support/tickets?view=queue')).status, 403);
  const cola = await ctx.a.admin.get('/support/tickets?view=queue');
  assert.deepEqual(cola.body.data.map((t) => t.id), [id]);
  assert.equal((await ctx.a.admin.post(`/support/tickets/${id}/messages`, { body: 'Revisar con TI.', internal: true })).status, 201);
  assert.equal((await ctx.a.student.post(`/support/tickets/${id}/messages`, { body: 'Nota secreta', internal: true })).status, 403);
  const vista = await ctx.a.student.get(`/support/tickets/${id}`);
  assert.equal(vista.body.data.messages.some((m) => m.internal), false);
  // Responsable: solo la dirección de esa institución.
  assert.equal((await ctx.a.admin.patch(`/support/tickets/${id}`, { assigneeId: ctx.a.teacher.user.id })).status, 422);
  assert.equal((await ctx.a.admin.patch(`/support/tickets/${id}`, { assigneeId: ctx.a.admin.user.id, status: 'in_progress' })).status, 200);
  assert.equal((await ctx.platform.get(`/support/tickets/${id}`)).status, 404);
  // Escalada: la plataforma la ve y la puede tomar.
  assert.equal((await ctx.a.admin.patch(`/support/tickets/${id}`, { escalated: true })).status, 200);
  assert.deepEqual((await ctx.platform.get('/support/tickets?view=queue')).body.data.map((t) => t.id), [id]);
  const tomada = await ctx.platform.patch(`/support/tickets/${id}`, { assigneeId: ctx.platform.user.id, status: 'resolved' });
  assert.equal(tomada.status, 200, JSON.stringify(tomada.body));
  assert.ok(tomada.body.data.resolvedAt);
  // Si quien abrió responde a una resuelta, vuelve a la bandeja.
  await ctx.a.student.post(`/support/tickets/${id}/messages`, { body: 'Sigue pasando, lo siento.' });
  assert.equal((await ctx.a.student.get(`/support/tickets/${id}`)).body.data.status, 'open');
  assert.equal((await ctx.a.student.patch(`/support/tickets/${id}`, { status: 'closed' })).status, 403);
});

test('hallazgos: la auditoría escribe con alcance real; la dirección responde', async () => {
  const ajeno = await setupCourse(ctx.b, 'F4-B');
  assert.equal((await ctx.auditor.post('/audit/findings', { title: 'Curso ajeno', description: 'No debería poder referirse a él.', severity: 'low', scopeType: 'course', scopeRef: String(ajeno.courseId) })).status, 422);
  const creado = await ctx.auditor.post('/audit/findings', {
    title: 'Faltan fuentes', description: 'El curso usa el tutor sin fuentes activas.', severity: 'high', scopeType: 'course', scopeRef: String(ctx.curso.courseId),
  });
  assert.equal(creado.status, 201, JSON.stringify(creado.body));
  const id = creado.body.data.id;
  assert.equal((await ctx.a.teacher.get('/audit/findings')).status, 403);
  assert.equal((await ctx.a.admin.patch(`/audit/findings/${id}`, { title: 'Cambiado' })).status, 403);
  assert.equal((await ctx.auditor.patch(`/audit/findings/${id}`, { status: 'resolved' })).status, 403);
  const respuesta = await ctx.a.admin.patch(`/audit/findings/${id}`, { status: 'acknowledged', response: 'Se agregarán fuentes esta semana.' });
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.body.data.response, 'Se agregarán fuentes esta semana.');
  assert.equal((await ctx.auditor.patch(`/audit/findings/${id}`, { severity: 'low' })).status, 422);
  assert.equal((await ctx.b.admin.get('/audit/findings')).body.data.length, 0);
});

test('periodos, grupos e importación CSV con revisión previa', async () => {
  assert.equal((await ctx.a.admin.post('/institution/periods', { name: 'I-2027', startsOn: '2027-06-01', endsOn: '2027-02-01' })).status, 422);
  const periodo = await ctx.a.admin.post('/institution/periods', { name: 'I-2027', startsOn: '2027-02-01', endsOn: '2027-06-30' });
  assert.equal(periodo.status, 201, JSON.stringify(periodo.body));
  const grupo = await ctx.a.admin.post('/institution/groups', { name: '7-A', periodId: periodo.body.data.id });
  assert.equal(grupo.status, 201);
  ctx.grupoId = grupo.body.data.id;
  assert.equal((await ctx.b.admin.post('/institution/groups', { name: 'X', periodId: periodo.body.data.id })).status, 422);
  assert.equal((await ctx.b.admin.get(`/institution/groups/${ctx.grupoId}/members`)).status, 404);
  assert.equal((await ctx.a.admin.post(`/institution/groups/${ctx.grupoId}/members`, { userIds: [ctx.b.student.user.id] })).status, 422);

  const conErrores = 'correo,nombre,rol,grupo\nana.f4@prueba.test,Ana,estudiante,7-A\nana.f4@prueba.test,Ana Bis,estudiante,\nmal,=HYPERLINK("x"),director,\nluis.f4@prueba.test,Luis,docente,7-A\npedro.f4@prueba.test,Pedro,estudiante,9-Z\n';
  const revision = await ctx.a.admin.post('/institution/users/import', { csv: conErrores });
  assert.equal(revision.status, 200, JSON.stringify(revision.body));
  assert.equal(revision.body.data.valid, 1);
  assert.equal(revision.body.data.invalid, 4);
  const errores = revision.body.data.rows.map((f) => f.errors.join(' '));
  assert.match(errores[1], /repetido/);
  assert.match(errores[2], /Correo no válido.*fórmula|Correo no válido/);
  assert.match(errores[2], /empezar con/);
  assert.match(errores[3], /Solo los estudiantes/);
  assert.match(errores[4], /no existe/);
  assert.equal((await ctx.a.admin.post('/institution/users/import', { csv: conErrores, confirm: true })).status, 422);

  const valido = 'correo;nombre;rol;grupo\nana.f4@prueba.test;Ana Ficticia;estudiante;7-A\nluis.f4@prueba.test;Luis Ficticio;docente;\n';
  const importado = await ctx.a.admin.post('/institution/users/import', { csv: valido, confirm: true });
  assert.equal(importado.status, 200, JSON.stringify(importado.body));
  assert.equal(importado.body.data.created.length, 2);
  assert.ok(importado.body.data.created.every((p) => p.invitationToken));
  const miembros = await ctx.a.admin.get(`/institution/groups/${ctx.grupoId}/members`);
  assert.deepEqual(miembros.body.data.map((m) => m.email), ['ana.f4@prueba.test']);
  assert.equal((await ctx.a.teacher.post('/institution/users/import', { csv: valido })).status, 403);

  // Políticas: los topes vigentes de IA (con el valor por defecto si la institución no fija uno).
  const politicas = await ctx.a.admin.get('/institution/policies');
  assert.equal(politicas.status, 200);
  assert.ok(Number.isInteger(politicas.body.data.aiDailyQuestionLimit) && politicas.body.data.aiDailyQuestionLimit > 0);
  assert.ok(Number.isInteger(politicas.body.data.aiDailyQuestionLimitPerUser));
  assert.equal(typeof politicas.body.data.justificationDays, 'number');
  assert.equal((await ctx.a.teacher.get('/institution/policies')).status, 403);
});

test('analítica institucional: oculta grupos pequeños; informes CSV protegidos contra fórmulas', async () => {
  await ctx.a.teacher.patch(`/courses/${ctx.curso.courseId}`, { title: '=SUMA(A1:A9)' });
  const analitica = await ctx.a.admin.get('/institution/academic-analytics');
  assert.equal(analitica.status, 200, JSON.stringify(analitica.body));
  const fila = analitica.body.data.courses.find((c) => c.course.id === ctx.curso.courseId);
  assert.equal(fila.students, 1);
  assert.equal(fila.suppressed, true);
  assert.equal(fila.completionPct, null);
  assert.equal((await ctx.a.admin.get(`/institution/academic-analytics?groupId=${ctx.grupoId}`)).status, 200);
  assert.equal((await ctx.b.admin.get(`/institution/academic-analytics?groupId=${ctx.grupoId}`)).status, 422);
  assert.equal((await ctx.a.teacher.get('/institution/academic-analytics')).status, 403);

  const lista = await ctx.auditor.get('/reports');
  assert.deepEqual(lista.body.data.map((i) => i.key), ['academic', 'audit', 'findings']);
  const csv = await ctx.a.admin.get('/reports/academic.csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, /"'=SUMA\(A1:A9\)"/);
  assert.match(csv.text, /Oculto: menos de 3 estudiantes/);
  assert.equal((await ctx.auditor.get('/reports/support.csv')).status, 403);
  assert.equal((await ctx.a.student.get('/reports')).status, 403);
  const soporte = await ctx.a.admin.get('/reports/support.csv');
  assert.match(soporte.text, /No puedo entrar/);
});

test('cuentas globales: solo la plataforma, con búsqueda y filtros', async () => {
  const res = await ctx.platform.get('/platform/accounts?q=Fase4&role=student');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const nombres = res.body.data.map((u) => u.institution?.name);
  assert.ok(nombres.includes('Institución Fase4 A') && nombres.includes('Institución Fase4 B'));
  assert.ok(res.body.data.every((u) => u.role === 'student' && u.passwordHash === undefined));
  assert.equal((await ctx.a.admin.get('/platform/accounts')).status, 403);
});
