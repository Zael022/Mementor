import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

// Parte J1: el límite de registros por IP se baja a 10 para probarlo.
process.env.PUBLIC_SIGNUP_TEST_MAX = '10';
const { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, app, request } = await import('./helpers.js');
const { GuardianConsent, User } = await import('../src/models/index.js');
const { sentInTests } = await import('../src/services/mailService.js');
const { edadEn, purgeUnverifiedSignups } = await import('../src/services/publicAccountService.js');

const ctx = {};
const CLAVE = 'Clave-Segura-2026!';
const hace = (anios) => { const fecha = new Date(); fecha.setUTCFullYear(fecha.getUTCFullYear() - anios); fecha.setUTCDate(fecha.getUTCDate() - 2); return fecha.toISOString().slice(0, 10); };
const datos = (extra = {}) => ({
  email: `aprendiz.${Math.random().toString(36).slice(2, 8)}@prueba.test`, password: CLAVE, displayName: 'Aprendiz Público', birthDate: hace(25),
  acceptTerms: true, acceptPrivacy: true, website: '', startedAt: Date.now() - 10000, ...extra,
});
const enlace = (para, ruta) => {
  const correo = [...sentInTests].reverse().find((item) => item.to === para && item.text.includes(ruta));
  return correo ? /token=([a-f0-9]{64})/.exec(correo.text)[1] : null;
};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.publico@prueba.test');
  const platform = await loginAs('operador.publico@prueba.test');
  ctx.a = await setupInstitution(platform, 'Institución Pública A');
  ({ courseId: ctx.courseId } = await setupCourse(ctx.a, 'PUB-1'));
  ctx.anonimo = { post: (ruta, cuerpo) => request(app).post(`/api/v1${ruta}`).send(cuerpo) };
});

after(closeDatabase);

test('la edad se calcula por la fecha de cumpleaños', () => {
  assert.equal(edadEn('2010-12-03', new Date('2026-12-02T12:00:00Z')), 15);
  assert.equal(edadEn('2010-12-02', new Date('2026-12-02T12:00:00Z')), 16);
});

test('registro de una persona adulta: inactiva hasta confirmar el correo, con consentimientos', async () => {
  const persona = datos();
  const registro = await ctx.anonimo.post('/auth/register', persona);
  assert.equal(registro.status, 202, JSON.stringify(registro.body));
  const usuario = await User.findOne({ where: { email: persona.email } });
  assert.equal(usuario.role, 'learner');
  assert.equal(usuario.institutionId, null);
  assert.equal(usuario.status, 'invited');
  // Sin confirmar no entra.
  assert.equal((await ctx.anonimo.post('/auth/login', { email: persona.email, password: CLAVE })).status, 401);
  const token = enlace(persona.email, '/confirmar-cuenta');
  assert.ok(token);
  assert.equal((await ctx.anonimo.post('/auth/register/verify', { token })).status, 200);
  // El enlace es de un solo uso.
  assert.equal((await ctx.anonimo.post('/auth/register/verify', { token })).status, 422);
  const sesion = await ctx.anonimo.post('/auth/login', { email: persona.email, password: CLAVE });
  assert.equal(sesion.status, 200);
  assert.equal(sesion.body.data.user.role, 'learner');
  assert.deepEqual(sesion.body.data.user.account, { emailVerified: true, guardianStatus: 'not_required' });
  assert.deepEqual(sesion.body.data.pendingConsents, []);
  ctx.adulto = persona;
});

test('respuestas iguales con correo repetido; datos inválidos; sin aceptar términos', async () => {
  const repetido = await ctx.anonimo.post('/auth/register', datos({ email: ctx.adulto.email }));
  assert.equal(repetido.status, 202);
  assert.equal(await User.count({ where: { email: ctx.adulto.email } }), 1);
  assert.equal((await ctx.anonimo.post('/auth/register', datos({ acceptTerms: false }))).status, 422);
  assert.equal((await ctx.anonimo.post('/auth/register', datos({ password: 'corta' }))).status, 422);
});

test('menores de 13 no se registran y no se guarda nada', async () => {
  const nino = datos({ birthDate: hace(11) });
  const respuesta = await ctx.anonimo.post('/auth/register', nino);
  assert.equal(respuesta.status, 422);
  assert.match(respuesta.body.error.message, /13 años/);
  assert.equal(await User.count({ where: { email: nino.email } }), 0);
});

test('menores de 13 a 17: necesitan a su persona responsable antes de matricularse', async () => {
  assert.equal((await ctx.anonimo.post('/auth/register', datos({ birthDate: hace(15) }))).status, 422); // falta el responsable
  const joven = datos({ birthDate: hace(15), guardianEmail: 'familia.joven@prueba.test' });
  assert.equal((await ctx.anonimo.post('/auth/register', joven)).status, 202);
  const usuario = await User.findOne({ where: { email: joven.email } });
  assert.equal(usuario.guardianStatus, 'pending');
  await ctx.anonimo.post('/auth/register/verify', { token: enlace(joven.email, '/confirmar-cuenta') });
  const sesion = await ctx.anonimo.post('/auth/login', { email: joven.email, password: CLAVE });
  assert.equal(sesion.body.data.user.account.guardianStatus, 'pending');
  const autorizar = enlace('familia.joven@prueba.test', '/autorizar-responsable');
  assert.ok(autorizar);
  const aprobado = await ctx.anonimo.post('/auth/guardian/approve', { token: autorizar });
  assert.equal(aprobado.status, 200);
  assert.equal((await User.findByPk(usuario.id)).guardianStatus, 'approved');
  assert.ok((await GuardianConsent.findOne({ where: { userId: usuario.id } })).approvedAt);
});

test('anti-bots: el campo oculto y los envíos instantáneos no crean cuentas', async () => {
  const bot = datos({ website: 'https://spam.test' });
  assert.equal((await ctx.anonimo.post('/auth/register', bot)).status, 202);
  const rapido = datos({ startedAt: Date.now() });
  assert.equal((await ctx.anonimo.post('/auth/register', rapido)).status, 202);
  assert.equal(await User.count({ where: { email: [bot.email, rapido.email] } }), 0);
});

test('un aprendiz público no ve nada de ninguna institución sin matrícula', async () => {
  const persona = await loginAs(ctx.adulto.email, CLAVE);
  assert.equal((await persona.get(`/courses/${ctx.courseId}`)).status, 404);
  assert.equal((await persona.get('/library/books')).status, 403);
  // Parte J2b: sin cursos del catálogo no tiene ninguna sala.
  assert.deepEqual((await persona.get('/forums/rooms')).body.data.rooms, []);
  assert.equal((await persona.get('/campuses')).status, 403);
  const cursos = await persona.get('/courses');
  assert.deepEqual(cursos.body.data, []);
});

test('límite de registros por IP', async () => {
  const estados = [];
  for (let i = 0; i < 3; i += 1) estados.push((await ctx.anonimo.post('/auth/register', datos())).status);
  assert.ok(estados.includes(429), `esperaba un 429 en ${estados}`);
});

test('las cuentas personales nunca confirmadas se borran a los 7 días', async () => {
  const viejo = await User.findOne({ where: { publicSignup: true, emailVerifiedAt: null, status: 'invited' } });
  assert.ok(viejo, 'esperaba una cuenta sin confirmar de las pruebas anteriores');
  assert.equal(await purgeUnverifiedSignups(), 0); // recién creada: se conserva
  const confirmadas = await User.count({ where: { publicSignup: true, status: 'active' } });
  assert.ok(await purgeUnverifiedSignups(new Date(Date.now() + 8 * 24 * 3600000)) >= 1);
  assert.equal(await User.findByPk(viejo.id), null);
  assert.equal(await User.count({ where: { publicSignup: true, status: 'active' } }), confirmadas);
});
