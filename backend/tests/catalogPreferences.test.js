import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Sequelize } from 'sequelize';
process.env.DELETION_PROCESSOR = 'local';
const { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, app, request, PASSWORD } = await import('./helpers.js');
const { CatalogPreference, GuardianConsent, User, sequelize } = await import('../src/models/index.js');
const { hashPassword } = await import('../src/utils/security.js');
const { sentInTests } = await import('../src/services/mailService.js');

const ctx = {};
const require = createRequire(import.meta.url);
const answers = {
  interests: ['science'], otherInterest: '', goal: 'education', levels: [{ area: 'science', level: 'beginner' }], weeklyHours: '2to5', schedules: ['night'],
  modality: 'virtual', province: '', canton: '', budget: 'free', budgetAmount: null, budgetCurrency: 'CRC', language: 'es', certificate: false, accessibility: [],
};
before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.intereses@prueba.test');
  const platform = await loginAs('operador.intereses@prueba.test');
  ctx.institution = await setupInstitution(platform, 'Intereses');
  const old = await User.create({ email: 'anterior.intereses@prueba.test', displayName: 'Aprendiz anterior', role: 'learner', status: 'active', passwordHash: await hashPassword(PASSWORD), publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-01-01' });
  ctx.old = await loginAs(old.email);
  const course = await ctx.institution.teacher.post('/courses', { code: 'PREF-1', title: 'Matemática desde cero' });
  ctx.courseId = course.body.data.id;
  await ctx.institution.teacher.patch(`/courses/${ctx.courseId}`, { status: 'published' });
  await ctx.institution.admin.put(`/courses/${ctx.courseId}/audience`, { audience: 'public' });
  const listing = { summary: 'Aprende matemática básica.', description: 'Curso para comenzar con matemática paso a paso.', objectives: 'Entender operaciones básicas.', targetAudience: 'Estudiantes de colegio que empiezan.', modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, priceAmount: 0, currency: 'CRC' };
  assert.equal((await ctx.institution.teacher.put(`/courses/${ctx.courseId}/listing`, listing)).status, 200);
  await ctx.institution.teacher.post(`/courses/${ctx.courseId}/listing/submit`);
  assert.equal((await ctx.institution.admin.post(`/courses/${ctx.courseId}/listing/review`, { decision: 'publish' })).status, 200);
});
after(closeDatabase);

test('el test se ofrece tras confirmar una cuenta nueva, no a cuentas anteriores', async () => {
  assert.equal((await ctx.old.get('/me/catalog-preferences')).body.data.status, 'not_started');
  const data = { email: 'nueva.intereses@prueba.test', password: 'Clave-Segura-2026!', displayName: 'Aprendiz nueva', birthDate: '1995-05-05', acceptTerms: true, acceptPrivacy: true, website: '', startedAt: Date.now() - 10000 };
  assert.equal((await request(app).post('/api/v1/auth/register').send(data)).status, 202);
  const mail = [...sentInTests].reverse().find((item) => item.to === data.email && item.text.includes('/confirmar-cuenta'));
  const token = /token=([a-f0-9]{64})/.exec(mail.text)[1];
  assert.equal((await request(app).post('/api/v1/auth/register/verify').send({ token })).status, 200);
  ctx.new = await loginAs(data.email, data.password);
  assert.equal((await ctx.new.get('/me/catalog-preferences')).body.data.status, 'pending');
  assert.equal((await ctx.new.delete('/me/catalog-preferences')).body.data.status, 'skipped');
  assert.equal((await ctx.new.get('/me/catalog-preferences')).body.data.status, 'skipped');
});

test('se guardan preferencias propias y los cursos reales respetan filtros y explican el motivo', async () => {
  assert.equal((await ctx.new.put('/me/catalog-preferences', answers)).status, 200);
  assert.equal((await ctx.old.get('/me/catalog-preferences')).body.data.answers, null);
  assert.equal((await ctx.institution.admin.get('/me/catalog-preferences')).status, 403);
  const suggestions = await ctx.new.get('/me/catalog-recommendations');
  assert.equal(suggestions.status, 200);
  assert.equal(suggestions.body.data.data.length, 1);
  assert.equal(suggestions.body.data.data[0].courseId, ctx.courseId);
  assert.match(suggestions.body.data.data[0].reasons.join(' '), /ciencias/);
  assert.match(suggestions.body.data.data[0].reasons.join(' '), /colegio/);
  assert.equal((await ctx.new.put('/me/catalog-preferences', { ...answers, modality: 'in_person' })).status, 200);
  assert.equal((await ctx.new.get('/me/catalog-recommendations')).body.data.reason, 'no_matches');
  assert.equal((await ctx.new.put('/me/catalog-preferences', { ...answers, accessibility: ['subtitles'] })).status, 200);
  assert.equal((await ctx.new.get('/me/catalog-recommendations')).body.data.reason, 'accessibility_unavailable');
  assert.equal((await ctx.new.put('/me/catalog-preferences', { ...answers, levels: [] })).status, 422);
});

test('una persona menor necesita autorización de la política vigente para guardar', async () => {
  const birth = `${new Date().getUTCFullYear() - 15}-01-01`;
  const user = await User.create({ email: 'menor.intereses@prueba.test', displayName: 'Aprendiz menor', role: 'learner', status: 'active', passwordHash: await hashPassword(PASSWORD), publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'approved', birthDate: birth });
  await GuardianConsent.create({ userId: user.id, guardianEmail: 'familia.intereses@prueba.test', tokenHash: 'a'.repeat(64), expiresAt: new Date(Date.now() + 60000), approvedAt: new Date(), policyVersion: '2026-11-23' });
  const minor = await loginAs(user.email);
  await CatalogPreference.create({ userId: user.id, status: 'completed', answersJson: answers });
  assert.equal((await minor.get('/me/catalog-recommendations')).body.error.code, 'GUARDIAN_POLICY_REQUIRED');
  const blocked = await minor.put('/me/catalog-preferences', answers);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'GUARDIAN_POLICY_REQUIRED');
  assert.equal((await minor.post('/auth/guardian/resend', { guardianEmail: 'familia.intereses@prueba.test' })).status, 200);
  const mail = [...sentInTests].reverse().find((item) => item.to === 'familia.intereses@prueba.test' && item.text.includes('/autorizar-responsable'));
  const token = /token=([a-f0-9]{64})/.exec(mail.text)[1];
  assert.equal((await request(app).post('/api/v1/auth/guardian/approve').send({ token })).status, 200);
  assert.equal((await minor.put('/me/catalog-preferences', answers)).status, 200);
  assert.equal((await minor.get('/me/catalog-recommendations')).status, 200);
});

test('el presupuesto máximo respeta la moneda y no muestra cursos pagados como gratis', async () => {
  const listing = { summary: 'Aprende matemática básica.', description: 'Curso para comenzar con matemática paso a paso.', objectives: 'Entender operaciones básicas.', targetAudience: 'Personas que empiezan.', modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, priceAmount: 5000, currency: 'CRC', refundPolicy: 'Consulta las condiciones de devolución.' };
  assert.equal((await ctx.institution.admin.put(`/courses/${ctx.courseId}/listing`, listing)).status, 200);
  await ctx.new.put('/me/catalog-preferences', answers);
  assert.equal((await ctx.new.get('/me/catalog-recommendations')).body.data.reason, 'no_matches');
  await ctx.new.put('/me/catalog-preferences', { ...answers, budget: 'maximum', budgetAmount: 6000 });
  assert.equal((await ctx.new.get('/me/catalog-recommendations')).body.data.data.length, 1);
  await ctx.new.put('/me/catalog-preferences', { ...answers, budget: 'maximum', budgetAmount: 6000, budgetCurrency: 'USD' });
  assert.equal((await ctx.new.get('/me/catalog-recommendations')).body.data.reason, 'no_matches');
  await ctx.new.put('/me/catalog-preferences', { ...answers, accessibility: ['subtitles'] });
});

test('preferencias se incluyen en la copia y se eliminan con la baja', async () => {
  const copy = await ctx.new.get('/me/data-export');
  assert.equal(copy.status, 200);
  assert.match(JSON.stringify(copy.body), /subtitles/);
  const user = await User.findOne({ where: { email: 'nueva.intereses@prueba.test' } });
  assert.equal((await ctx.new.post('/me/deletion-request', { password: 'Clave-Segura-2026!', confirm: true })).status, 202);
  assert.equal(await CatalogPreference.findByPk(user.id), null);
});

test('la migración de preferencias admite down y up sin borrar usuarios', async () => {
  const migration = require('../database/migrations/20261204000500-preferencias-catalogo.js');
  const query = sequelize.getQueryInterface();
  const before = await User.count();
  await migration.down(query, Sequelize);
  try {
    assert.equal((await query.showAllTables()).includes('catalog_preferences'), false);
  } finally {
    await migration.up(query, Sequelize);
  }
  assert.equal(await User.count(), before);
  assert.ok((await query.describeTable('catalog_preferences')).answers_json);
});
