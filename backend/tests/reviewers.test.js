import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, PASSWORD, request, app } from './helpers.js';
import { Course, Enrollment, User } from '../src/models/index.js';
import { DEMO_COURSE } from '../src/services/demoContent.js';
import { sentInTests } from '../src/services/mailService.js';
import { ensureReviewerAccounts, parseReviewerEmails } from '../src/services/reviewerService.js';

// Cuentas de revisión: un grupo de cuentas (una por rol) y el cambio de perfil sin otra contraseña.
const CORREO = 'evaluadora@revision.test';
const tokenFrom = (message) => message.text.match(/token=([a-f0-9]{64})/)[1];

before(async () => { process.env.REVIEW_MODE = 'on'; await prepareDatabase(); });
after(async () => { delete process.env.REVIEW_MODE; await closeDatabase(); });

test('REVIEWER_EMAILS se lee sin repetir y sin correos inválidos', () => {
  assert.deepEqual(parseReviewerEmails(' A@x.test, a@x.test;no-es-correo b@y.test '), ['a@x.test', 'b@y.test']);
  assert.deepEqual(parseReviewerEmails(undefined), []);
});

test('crea el grupo con un perfil por rol, invita por correo y se puede repetir sin duplicar', async () => {
  const enviados = sentInTests.length;
  const [primero] = await ensureReviewerAccounts([CORREO]);
  assert.equal(primero.status, 'created');
  assert.equal(primero.invited, true);
  const invitacion = sentInTests.slice(enviados).find((m) => m.to === CORREO);
  assert.match(invitacion.subject, /revisión/);
  assert.match(invitacion.html, /Crear mi contraseña/);

  const principal = await User.findOne({ where: { email: CORREO } });
  const grupo = await User.findAll({ where: { reviewerGroupId: principal.id } });
  assert.deepEqual(grupo.map((u) => u.role).sort(), ['auditor', 'institution_admin', 'learner', 'student', 'teacher']);
  assert.ok(grupo.every((u) => u.status === 'active' && !u.isDemo));
  assert.ok(grupo.filter((u) => u.id !== principal.id).every((u) => u.passwordHash === null));

  // Curso de ejemplo con su estudiante y dos compañeros matriculados.
  assert.equal(primero.course, 'created');
  const curso = await Course.findOne({ where: { institutionId: principal.institutionId, code: DEMO_COURSE.code } });

  const estudiante = grupo.find((u) => u.role === 'student');
  assert.equal(await Enrollment.count({ where: { courseId: curso.id } }), 3);
  assert.ok(await Enrollment.findOne({ where: { courseId: curso.id, studentId: estudiante.id } }));

  // Un grupo creado antes tenía «Admin. de plataforma»: al volver a correr queda desactivado.
  const viejo = await User.create({ email: 'evaluadora+admin-plataforma@revision.test', role: 'platform_admin', status: 'active', reviewerGroupId: principal.id, displayName: 'Plataforma de revisión' });
  const [segundo] = await ensureReviewerAccounts([CORREO]);
  assert.equal((await viejo.reload()).status, 'disabled');
  assert.equal(segundo.status, 'ok');
  assert.equal(segundo.course, 'ok');
  assert.equal(await Course.count({ where: { institutionId: principal.institutionId } }), 1);
  assert.equal(await User.count({ where: { reviewerGroupId: principal.id, status: 'active' } }), 5);

  // Con el enlace de la invitación se crea la contraseña de la cuenta principal.
  const creada = await request(app).post('/api/v1/auth/password/reset').send({ token: tokenFrom(invitacion), password: PASSWORD });
  assert.equal(creada.status, 200);
});

test('no toma una cuenta real que ya use ese correo', async () => {
  await createPlatformAdmin('real@revision.test');
  const [resultado] = await ensureReviewerAccounts(['real@revision.test']);
  assert.equal(resultado.status, 'skipped');
  assert.equal((await User.findOne({ where: { email: 'real@revision.test' } })).reviewerGroupId, null);
});

test('la cuenta de revisión cambia de perfil; las cuentas del grupo no entran con contraseña', async () => {
  const docente = await loginAs(CORREO);
  assert.equal(docente.user.role, 'teacher');
  assert.equal(docente.user.reviewRoles.length, 5);
  assert.ok(!docente.user.reviewRoles.some((perfil) => perfil.role === 'platform_admin'));

  const cambio = await docente.post('/auth/review/switch', { role: 'student' });
  assert.equal(cambio.status, 200);
  assert.equal(cambio.body.data.user.role, 'student');
  // Ya aceptó los documentos como docente: no se le vuelven a pedir.
  assert.deepEqual(cambio.body.data.pendingConsents, []);
  // La sesión anterior quedó cerrada y la nueva es la del estudiante.
  const yo = await docente.agent.get('/api/v1/auth/me');
  assert.equal(yo.body.data.user.role, 'student');
  const csrf = cambio.body.data.csrfToken;
  // «Admin. de plataforma» ya no es un perfil de revisión: vería todas las instituciones.
  const aPlataforma = await docente.agent.post('/api/v1/auth/review/switch').set('x-csrf-token', csrf).send({ role: 'platform_admin' });
  assert.equal(aPlataforma.status, 403);
  const deVuelta = await docente.agent.post('/api/v1/auth/review/switch').set('x-csrf-token', csrf).send({ role: 'learner' });
  assert.equal(deVuelta.status, 200);
  assert.equal(deVuelta.body.data.user.institutionId, null);

  // Al apagar el modo aislado, la sesión privilegiada y el acceso por contraseña dejan de funcionar.
  process.env.REVIEW_MODE = 'off';
  assert.equal((await docente.agent.get('/api/v1/auth/me')).status, 401);
  // Con la contraseña correcta se explica que el modo está apagado; con una incorrecta, el error de siempre.
  const apagado = await request(app).post('/api/v1/auth/login').send({ email: CORREO, password: PASSWORD });
  assert.equal(apagado.status, 403);
  assert.equal(apagado.body.error.code, 'REVIEW_DISABLED');
  assert.equal((await request(app).post('/api/v1/auth/login').send({ email: CORREO, password: 'OtraClave2026' })).status, 401);
  await assert.rejects(ensureReviewerAccounts(['otra@revision.test']), { status: 403 });
  process.env.REVIEW_MODE = 'on';

  const sinClave = await request(app).post('/api/v1/auth/login').send({ email: 'evaluadora+estudiante@revision.test', password: PASSWORD });
  assert.equal(sinClave.status, 401);
});

test('una cuenta normal no puede cambiar de perfil', async () => {
  const normal = await loginAs('real@revision.test');
  assert.equal(normal.user.reviewRoles, undefined);
  const intento = await normal.post('/auth/review/switch', { role: 'student' });
  assert.equal(intento.status, 403);
});
