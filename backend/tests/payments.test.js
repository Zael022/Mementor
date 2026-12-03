import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, app, request, PASSWORD } from './helpers.js';
import { Enrollment, GuardianConsent, Payment, PaymentEvent, User } from '../src/models/index.js';
import { sentInTests } from '../src/services/mailService.js';
import { expirePending } from '../src/services/paymentService.js';
import { secretoWebhook } from '../src/payments/providers.js';
import { firmar } from '../src/utils/webhookSignature.js';
import { hashPassword } from '../src/utils/security.js';

// Parte J3: pagos simulados. La matrícula se activa solo con el webhook firmado; cada evento cuenta una vez.
const ctx = {};
const anonimo = () => ({
  get: (ruta) => request(app).get(`/api/v1${ruta}`),
  post: (ruta, cuerpo, cabeceras = {}) => request(app).post(`/api/v1${ruta}`).set(cabeceras).send(cuerpo),
});
const FICHA = {
  summary: 'Fracciones con práctica guiada y ejercicios corregidos.', description: 'Curso de pago para repasar fracciones con acompañamiento.',
  objectives: 'Dominar operaciones con fracciones.', targetAudience: 'Personas adultas.', modality: 'virtual', language: 'es', level: 'beginner',
  selfPaced: true, priceAmount: 15000, currency: 'CRC', capacity: 2, refundPolicy: 'Reembolso completo en los primeros 7 días.',
};
const referencia = (url) => url.split('/').pop();

async function aprendiz(email, extra = {}) {
  const user = await User.create({ email, displayName: `Aprendiz ${email.split('@')[0]}`, role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05', ...extra });
  return { sesion: await loginAs(email), user };
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.pagos@prueba.test');
  const platform = await loginAs('operador.pagos@prueba.test');
  ctx.a = await setupInstitution(platform, 'Pagos A');
  ctx.b = await setupInstitution(platform, 'Pagos B');
  const curso = await ctx.a.teacher.post('/courses', { code: 'PAGO-1', title: 'Fracciones con acompañamiento' });
  ctx.cursoId = curso.body.data.id;
  await ctx.a.teacher.patch(`/courses/${ctx.cursoId}`, { status: 'published' });
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/audience`, { audience: 'public' });
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/listing`, FICHA);
  await ctx.a.admin.post(`/courses/${ctx.cursoId}/listing/review`, { decision: 'publish' });
  ctx.fichaId = (await ctx.a.admin.get(`/courses/${ctx.cursoId}/listing`)).body.data.listing.id;
  ctx.ana = await aprendiz('ana.pagos@prueba.test');
  ctx.beto = await aprendiz('beto.pagos@prueba.test');
  ctx.carla = await aprendiz('carla.pagos@prueba.test');
  ctx.joven = await aprendiz('joven.pagos@prueba.test', { guardianStatus: 'approved', birthDate: '2011-03-03' });
  await GuardianConsent.create({ userId: ctx.joven.user.id, guardianEmail: 'familia.pagos@prueba.test', tokenHash: 'x'.repeat(64), expiresAt: new Date(), approvedAt: new Date(), policyVersion: '1' });
  ctx.publico = anonimo();
});

after(closeDatabase);

test('pago rechazado: no matricula; luego aprobado con tarjeta de prueba', async () => {
  const inicio = await ctx.ana.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  assert.equal(inicio.status, 201, JSON.stringify(inicio.body));
  assert.match(inicio.body.data.checkoutUrl, /\/pasarela-de-pruebas\/sim_[a-f0-9]{32}$/);
  ctx.refAna = referencia(inicio.body.data.checkoutUrl);
  // Un segundo intento reutiliza la misma sesión.
  assert.equal((await ctx.ana.sesion.post(`/catalog/${ctx.fichaId}/checkout`)).body.data.payment, inicio.body.data.payment);
  const pagina = await ctx.publico.get(`/test-gateway/sessions/${ctx.refAna}`);
  assert.equal(pagina.body.data.amount, 15000);
  assert.equal(pagina.body.data.testMode, true);
  assert.ok(!JSON.stringify(pagina.body).includes('ana.pagos'), 'la pasarela no expone a la persona');
  // Tarjetas reales: no.
  assert.equal((await ctx.publico.post(`/test-gateway/sessions/${ctx.refAna}/pay`, { cardNumber: '4111 1111 1111 1111' })).status, 422);
  const rechazo = await ctx.publico.post(`/test-gateway/sessions/${ctx.refAna}/pay`, { cardNumber: '4000 0000 0000 0002' });
  assert.equal(rechazo.body.data.result, 'rechazada');
  assert.equal((await ctx.ana.sesion.get(`/payments/${inicio.body.data.payment}`)).body.data.status, 'failed');
  assert.equal(await Enrollment.count({ where: { courseId: ctx.cursoId, studentId: ctx.ana.user.id } }), 0);
  // Nuevo intento, aprobado.
  const segundo = await ctx.ana.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  ctx.pagoAna = segundo.body.data.payment;
  const aprobado = await ctx.publico.post(`/test-gateway/sessions/${referencia(segundo.body.data.checkoutUrl)}/pay`, { cardNumber: '4242424242424242' });
  assert.equal(aprobado.body.data.result, 'aprobada');
  const pago = (await ctx.ana.sesion.get(`/payments/${ctx.pagoAna}`)).body.data;
  assert.equal(pago.status, 'paid');
  assert.match(pago.receiptNumber, /^MEN-\d{4}-\d{6}$/);
  assert.equal((await ctx.ana.sesion.get(`/courses/${ctx.cursoId}`)).status, 200);
  assert.ok(sentInTests.some((correo) => correo.to === 'ana.pagos@prueba.test' && correo.subject.startsWith('Recibo')));
  const recibo = await ctx.ana.sesion.get(`/payments/${ctx.pagoAna}/receipt`);
  assert.equal(recibo.body.data.amount, 15000);
  // La sesión cerrada no se vuelve a pagar.
  assert.equal((await ctx.publico.post(`/test-gateway/sessions/${referencia(segundo.body.data.checkoutUrl)}/pay`, { cardNumber: '4242424242424242' })).status, 409);
});

test('webhook: firma obligatoria y eventos idempotentes', async () => {
  const pago = await Payment.findOne({ where: { publicId: ctx.pagoAna } });
  const evento = JSON.stringify({ id: 'evt_repetido_1', type: 'payment.succeeded', data: { reference: pago.providerRef } });
  assert.equal((await ctx.publico.post('/payments/webhooks/simulado', JSON.parse(evento), { 'x-mentor-signature': 't=1,v1=abc' })).status, 401);
  const viejo = firmar(secretoWebhook('simulado'), evento, Math.floor(Date.now() / 1000) - 3600);
  assert.equal((await ctx.publico.post('/payments/webhooks/simulado', JSON.parse(evento), { 'x-mentor-signature': viejo })).status, 401);
  // El mismo evento dos veces: la segunda no hace nada.
  const cabecera = { 'x-mentor-signature': firmar(secretoWebhook('simulado'), evento), 'content-type': 'application/json' };
  const primero = await request(app).post('/api/v1/payments/webhooks/simulado').set(cabecera).send(evento);
  assert.equal(primero.status, 200, JSON.stringify(primero.body));
  const repetido = await request(app).post('/api/v1/payments/webhooks/simulado').set(cabecera).send(evento);
  assert.equal(repetido.body.data.duplicate, true);
  assert.equal(await PaymentEvent.count({ where: { eventId: 'evt_repetido_1' } }), 1);
  assert.equal(await Enrollment.count({ where: { courseId: ctx.cursoId, studentId: ctx.ana.user.id } }), 1);
});

test('menores: el enlace de pago va a la persona responsable', async () => {
  assert.equal((await ctx.joven.sesion.get(`/catalog/${ctx.fichaId}`)).body.data.viewer.payer, 'guardian');
  const inicio = await ctx.joven.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  assert.equal(inicio.status, 201);
  assert.deepEqual(Object.keys(inicio.body.data).sort(), ['payment', 'sentToGuardian']);
  const correo = [...sentInTests].reverse().find((item) => item.to === 'familia.pagos@prueba.test');
  assert.ok(correo && /pasarela-de-pruebas\/sim_/.test(correo.text) && /MODO DE PRUEBAS/.test(correo.text));
  ctx.refJoven = /pasarela-de-pruebas\/(sim_[a-f0-9]+)/.exec(correo.text)[1];
});

test('cupo: no se crea la sesión si está lleno; si se llenó mientras pagaba, se reembolsa', async () => {
  // Cupo 2: Ana matriculada + la reserva del joven = lleno para Beto.
  assert.equal((await ctx.beto.sesion.post(`/catalog/${ctx.fichaId}/checkout`)).body.error.code, 'COURSE_FULL');
  // Se sube el cupo a 3 y Beto y Carla abren sesión; Beto paga primero y Carla queda sin lugar.
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/listing`, { ...FICHA, capacity: 3 });
  const beto = await ctx.beto.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  await ctx.publico.post(`/test-gateway/sessions/${ctx.refJoven}/pay`, { cardNumber: '4242424242424242' });
  await ctx.publico.post(`/test-gateway/sessions/${referencia(beto.body.data.checkoutUrl)}/pay`, { cardNumber: '4242424242424242' });
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/listing`, { ...FICHA, capacity: 4 });
  const carla = await ctx.carla.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/listing`, { ...FICHA, capacity: 3 });
  const resultado = await ctx.publico.post(`/test-gateway/sessions/${referencia(carla.body.data.checkoutUrl)}/pay`, { cardNumber: '4242424242424242' });
  assert.equal(resultado.body.data.status, 'refunded');
  assert.equal((await ctx.carla.sesion.get(`/payments/${carla.body.data.payment}`)).body.data.status, 'refunded');
  assert.equal(await Enrollment.count({ where: { courseId: ctx.cursoId, studentId: ctx.carla.user.id, status: 'active' } }), 0);
  assert.equal(await Enrollment.count({ where: { courseId: ctx.cursoId, studentId: ctx.joven.user.id, status: 'active' } }), 1);
});

test('reembolso: la persona lo pide y la administración decide', async () => {
  assert.equal((await ctx.ana.sesion.post(`/payments/${ctx.pagoAna}/refund-request`, { reason: 'corto' })).status, 422);
  const pedido = await ctx.ana.sesion.post(`/payments/${ctx.pagoAna}/refund-request`, { reason: 'El horario ya no me sirve, no avancé en el curso.' });
  assert.equal(pedido.status, 201);
  assert.equal((await ctx.ana.sesion.post(`/payments/${ctx.pagoAna}/refund-request`, { reason: 'Otra vez la misma solicitud.' })).body.error.code, 'ALREADY_REQUESTED');
  // Otra institución y otras personas no lo ven ni lo deciden.
  assert.equal((await ctx.beto.sesion.get(`/payments/${ctx.pagoAna}`)).status, 404);
  assert.equal((await ctx.b.admin.post(`/refund-requests/${pedido.body.data.id}/decide`, { decision: 'approve' })).status, 404);
  assert.equal((await ctx.a.teacher.get('/institution/sales')).status, 403);
  const ventas = await ctx.a.admin.get('/institution/sales');
  assert.equal(ventas.body.data.testMode, true);
  assert.equal(ventas.body.data.totals.CRC.paid, 45000);
  assert.equal(ventas.body.data.payments.find((pago) => pago.id === ctx.pagoAna).refundRequest.status, 'pending');
  assert.equal((await ctx.a.admin.post(`/refund-requests/${pedido.body.data.id}/decide`, { decision: 'reject' })).status, 422);
  const decision = await ctx.a.admin.post(`/refund-requests/${pedido.body.data.id}/decide`, { decision: 'approve', note: 'Dentro de los 7 días.' });
  assert.equal(decision.body.data.paymentStatus, 'refunded');
  assert.equal((await ctx.ana.sesion.get(`/courses/${ctx.cursoId}`)).status, 404);
  assert.equal((await ctx.ana.sesion.get('/payments/mine')).body.data.find((pago) => pago.id === ctx.pagoAna).refundRequest.status, 'approved');
});

test('pagos vencidos y copia de datos sin tarjeta', async () => {
  const beto2 = await aprendiz('dario.pagos@prueba.test');
  await ctx.a.admin.put(`/courses/${ctx.cursoId}/listing`, { ...FICHA, capacity: null });
  const inicio = await beto2.sesion.post(`/catalog/${ctx.fichaId}/checkout`);
  assert.equal(await expirePending(new Date(Date.now() + 31 * 60000)), 1);
  assert.equal((await beto2.sesion.get(`/payments/${inicio.body.data.payment}`)).body.data.status, 'expired');
  assert.equal((await ctx.publico.post(`/test-gateway/sessions/${referencia(inicio.body.data.checkoutUrl)}/pay`, { cardNumber: '4242424242424242' })).status, 409);
  const copia = await ctx.ana.sesion.get('/me/data-export');
  assert.equal(copia.status, 200);
  assert.ok(copia.body.data.payments.length >= 2);
  assert.ok(!JSON.stringify(copia.body).includes('4242'));
});
