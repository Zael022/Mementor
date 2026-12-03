import { randomBytes } from 'node:crypto';
import { Op } from 'sequelize';
import {
  CatalogListing, Course, Enrollment, GuardianConsent, Institution, Payment, PaymentEvent, RefundRequest, User, sequelize,
} from '../models/index.js';
import { proveedor, secretoWebhook } from '../payments/providers.js';
import { AppError, conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { verificarFirma } from '../utils/webhookSignature.js';
import { recordAudit } from './auditService.js';
import { appUrl, sendMail } from './mailService.js';
import { exigirCuentaHabilitada } from './publicAccountService.js';

// Pagos del catálogo (Parte J3, ADR 0018).
// La matrícula se activa SOLO con el webhook verificado del proveedor; cada evento se procesa una sola vez.
// Las personas de 13 a 17 años no pagan: el enlace de pago va a su persona responsable.

const MINUTOS_PAGO = 30;
const HORAS_PAGO_RESPONSABLE = 72;

const precio = (valor) => Number(valor);
const ahora = () => clock.now();

// Correo que no detiene el flujo si el servidor de correo no está configurado.
function avisar(transaction, para, asunto, lineas) {
  const enviar = () => sendMail({ to: para, subject: asunto, text: lineas.join('\n') }).catch(() => {});
  if (transaction) transaction.afterCommit(enviar);
  else enviar();
}

export const pagoDto = (pago) => ({
  id: pago.publicId, courseId: pago.courseId, course: pago.course?.title, institution: pago.institution?.name,
  amount: precio(pago.amount), currency: pago.currency, status: pago.status, provider: pago.provider, testMode: proveedor(pago.provider).modoPruebas,
  paidByGuardian: Boolean(pago.payerEmail), expiresAt: pago.expiresAt, paidAt: pago.paidAt, refundedAt: pago.refundedAt,
  failureReason: pago.failureReason, refundReason: pago.refundReason, receiptNumber: pago.receiptNumber, createdAt: pago.createdAt,
  refundRequest: pago.refundRequests?.length
    ? (({ id, status, reason, decisionNote, createdAt }) => ({ id, status, reason, decisionNote, createdAt }))([...pago.refundRequests].sort((a, b) => b.id - a.id)[0])
    : null,
});

// Matrículas activas del catálogo más pagos pendientes vigentes de otras personas (reservan cupo mientras pagan).
async function ocupacion(ficha, userId, transaction) {
  const activas = await Enrollment.count({ where: { courseId: ficha.courseId, status: 'active', source: 'catalog' }, transaction });
  const reservas = await Payment.count({ where: { listingId: ficha.id, status: 'pending', expiresAt: { [Op.gt]: ahora() }, userId: { [Op.ne]: userId } }, transaction });
  return { activas, reservas };
}

// Correo de la persona responsable que autorizó la cuenta (la más reciente).
async function correoResponsable(userId) {
  const consentimiento = await GuardianConsent.findOne({ where: { userId, approvedAt: { [Op.ne]: null } }, order: [['id', 'DESC']] });
  return consentimiento?.guardianEmail || null;
}

// ---------- Inicio del pago ----------

export async function checkout(user, listingId) {
  if (user.role !== 'learner') throw forbidden('Los cursos del catálogo se toman con una cuenta personal.');
  exigirCuentaHabilitada(user);
  const pasarela = proveedor();
  return sequelize.transaction(async (transaction) => {
    const ficha = await CatalogListing.findOne({
      where: { id: listingId, status: 'published' }, transaction, lock: { level: transaction.LOCK.UPDATE, of: CatalogListing },
      include: [
        { model: Course, as: 'course', required: true, where: { status: 'published', audience: 'public' }, attributes: ['id', 'title'] },
        { model: Institution, as: 'institution', required: true, where: { status: 'active' }, attributes: ['id', 'name'] },
      ],
    });
    if (!ficha) throw notFound('Curso no encontrado en el catálogo.');
    if (!(precio(ficha.priceAmount) > 0)) throw conflict('FREE_COURSE', 'Este curso es gratis: matricúlate directamente.');
    if (await Enrollment.findOne({ where: { courseId: ficha.courseId, studentId: user.id, status: 'active' }, transaction })) {
      throw conflict('ALREADY_ENROLLED', 'Ya estás matriculado en este curso.');
    }
    // Un pago pendiente vigente se reutiliza (no se crean dos sesiones para lo mismo).
    const vigente = await Payment.findOne({ where: { listingId: ficha.id, userId: user.id, status: 'pending', expiresAt: { [Op.gt]: ahora() } }, transaction });
    const responsable = user.guardianStatus === 'approved' ? await correoResponsable(user.id) : null;
    if (user.guardianStatus === 'approved' && !responsable) throw conflict('GUARDIAN_PENDING', 'Falta el correo de tu persona responsable.');
    if (vigente) return respuestaCheckout(vigente, pasarela, responsable, transaction, ficha, user, false);

    const { activas, reservas } = await ocupacion(ficha, user.id, transaction);
    if (ficha.capacity && activas + reservas >= ficha.capacity) throw conflict('COURSE_FULL', 'El curso ya no tiene cupos.');

    const sesion = await pasarela.crearSesion();
    const horas = responsable ? HORAS_PAGO_RESPONSABLE : MINUTOS_PAGO / 60;
    const pago = await Payment.create({
      publicId: randomBytes(12).toString('hex'), listingId: ficha.id, courseId: ficha.courseId, institutionId: ficha.institutionId, userId: user.id,
      payerEmail: responsable, amount: ficha.priceAmount, currency: ficha.currency, status: 'pending', provider: pasarela.nombre,
      providerRef: sesion.referencia, expiresAt: new Date(ahora().getTime() + horas * 3600000),
    }, { transaction });
    await recordAudit({ actor: user, action: 'payment.created', resourceType: 'payment', resourceId: pago.id, metadata: { courseId: ficha.courseId, guardian: Boolean(responsable) }, transaction });
    return respuestaCheckout(pago, pasarela, responsable, transaction, ficha, user, true, sesion.urlPago);
  });
}

function respuestaCheckout(pago, pasarela, responsable, transaction, ficha, user, nuevo, urlPago = `${appUrl()}/pasarela-de-pruebas/${pago.providerRef}`) {
  if (responsable) {
    if (nuevo) {
      avisar(transaction, responsable, `Pago del curso «${ficha.course.title}» en MENTOR IA`, [
        'Hola:',
        '',
        `${user.displayName} quiere matricularse en «${ficha.course.title}» (${ficha.institution.name}), que tiene un costo de ${precio(ficha.priceAmount)} ${ficha.currency}.`,
        'Como es menor de edad, el pago lo hace su persona responsable. Si estás de acuerdo, paga desde este enlace (vence en 72 horas):',
        urlPago,
        '',
        pasarela.modoPruebas ? 'MODO DE PRUEBAS: no se cobra dinero.' : '',
        'Si no reconoces esta solicitud, ignora este correo.',
      ]);
    }
    return { payment: pago.publicId, sentToGuardian: true };
  }
  return { payment: pago.publicId, checkoutUrl: urlPago, sentToGuardian: false };
}

// ---------- Webhook ----------

// Procesa un evento firmado del proveedor. Devuelve el resultado; un evento repetido no hace nada.
export async function handleWebhook(nombre, cuerpo, firma) {
  if (!verificarFirma(secretoWebhook(nombre), firma, cuerpo)) throw new AppError(401, 'BAD_SIGNATURE', 'Firma no válida.');
  let evento;
  try { evento = JSON.parse(cuerpo); } catch { throw invalid('Evento no válido.'); }
  if (!evento?.id || !['payment.succeeded', 'payment.failed'].includes(evento.type) || !evento.data?.reference) throw invalid('Evento no válido.');

  return sequelize.transaction(async (transaction) => {
    if (await PaymentEvent.findOne({ where: { provider: nombre, eventId: String(evento.id) }, transaction })) return { duplicate: true };
    const pago = await Payment.findOne({ where: { provider: nombre, providerRef: evento.data.reference }, transaction, lock: transaction.LOCK.UPDATE });
    const registrar = (outcome) => PaymentEvent.create({ paymentId: pago?.id ?? null, provider: nombre, eventId: String(evento.id), type: evento.type, outcome }, { transaction });
    if (!pago) { await registrar('unknown_payment'); return { ignored: true }; }
    if (pago.status === 'paid' || pago.status === 'refunded') { await registrar('already_final'); return { ignored: true }; }

    if (evento.type === 'payment.failed') {
      await pago.update({ status: 'failed', failureReason: String(evento.data.reason || 'Pago rechazado').slice(0, 120) }, { transaction });
      await registrar('failed');
      await recordAudit({ actor: null, action: 'payment.failed', resourceType: 'payment', resourceId: pago.id, transaction });
      return { status: 'failed' };
    }
    return confirmarPago(pago, registrar, transaction);
  });
}

async function confirmarPago(pago, registrar, transaction) {
  const ficha = await CatalogListing.findByPk(pago.listingId, { transaction, lock: transaction.LOCK.UPDATE });
  const curso = await Course.findByPk(pago.courseId, { attributes: ['id', 'title'], transaction });
  const persona = await User.findByPk(pago.userId, { transaction });
  const activas = await Enrollment.count({ where: { courseId: pago.courseId, status: 'active', source: 'catalog' }, transaction });
  // Si el curso se llenó mientras pagaba, se reembolsa automáticamente.
  if (ficha?.capacity && activas >= ficha.capacity) {
    await proveedor(pago.provider).reembolsar(pago);
    await pago.update({ status: 'refunded', paidAt: ahora(), refundedAt: ahora(), refundReason: 'El curso se llenó mientras se procesaba el pago.' }, { transaction });
    await registrar('refunded_full');
    await recordAudit({ actor: null, action: 'payment.refunded_full', resourceType: 'payment', resourceId: pago.id, transaction });
    avisar(transaction, persona.email, `Reembolso de «${curso.title}»`, [`Hola, ${persona.displayName}:`, '', `El curso «${curso.title}» se llenó mientras se procesaba tu pago, así que lo reembolsamos completo.`]);
    return { status: 'refunded' };
  }
  const recibo = `MEN-${ahora().getUTCFullYear()}-${String(pago.id).padStart(6, '0')}`;
  await pago.update({ status: 'paid', paidAt: ahora(), receiptNumber: recibo }, { transaction });
  const existente = await Enrollment.findOne({ where: { courseId: pago.courseId, studentId: pago.userId }, transaction });
  if (existente) await existente.update({ status: 'active', source: 'catalog' }, { transaction });
  else await Enrollment.create({ courseId: pago.courseId, studentId: pago.userId, status: 'active', source: 'catalog' }, { transaction });
  await registrar('paid');
  await recordAudit({ actor: null, action: 'payment.paid', resourceType: 'payment', resourceId: pago.id, metadata: { courseId: pago.courseId }, transaction });
  avisar(transaction, persona.email, `Recibo de «${curso.title}»`, [
    `Hola, ${persona.displayName}:`, '', `Recibimos el pago de «${curso.title}». Ya estás matriculado.`,
    `Recibo ${recibo}: ${appUrl()}/aprendiz/pagos/${pago.publicId}/recibo`, '', 'Este recibo no es una factura electrónica.',
  ]);
  return { status: 'paid' };
}

// ---------- Consultas de la persona ----------

const incluirDetalle = [
  { model: Course, as: 'course', attributes: ['id', 'title'] },
  { model: Institution, as: 'institution', attributes: ['id', 'name'] },
  { model: RefundRequest, as: 'refundRequests', required: false },
];

// Los pendientes vencidos pasan a «vencido» (también lo hace la tarea de conservación).
export async function expirePending(momento = ahora()) {
  const [cantidad] = await Payment.update({ status: 'expired' }, { where: { status: 'pending', expiresAt: { [Op.lte]: momento } } });
  return cantidad;
}

export async function myPayments(user) {
  await expirePending();
  const pagos = await Payment.findAll({ where: { userId: user.id }, include: incluirDetalle, order: [['id', 'DESC']] });
  return pagos.map(pagoDto);
}

async function pagoPropio(user, publicId, transaction) {
  const pago = await Payment.findOne({ where: { publicId, userId: user.id }, include: incluirDetalle, transaction });
  if (!pago) throw notFound('Pago no encontrado.');
  return pago;
}

export async function getPayment(user, publicId) {
  await expirePending();
  return pagoDto(await pagoPropio(user, publicId));
}

// Recibo dentro de MENTOR (no es factura electrónica).
export async function receipt(user, publicId) {
  const pago = await pagoPropio(user, publicId);
  if (!['paid', 'refunded'].includes(pago.status) || !pago.receiptNumber) throw conflict('NO_RECEIPT', 'Este pago no tiene recibo.');
  return { ...pagoDto(pago), buyer: user.displayName, payerEmail: pago.payerEmail };
}

export async function requestRefund(user, publicId, reason) {
  const pago = await pagoPropio(user, publicId);
  if (pago.status !== 'paid') throw conflict('NOT_PAID', 'Solo se puede pedir el reembolso de un pago aprobado.');
  if (pago.refundRequests.some((solicitud) => solicitud.status === 'pending')) throw conflict('ALREADY_REQUESTED', 'Ya pediste el reembolso de este pago.');
  const solicitud = await RefundRequest.create({ paymentId: pago.id, userId: user.id, reason });
  await recordAudit({ actor: user, action: 'refund.requested', resourceType: 'payment', resourceId: pago.id });
  return { id: solicitud.id, status: solicitud.status };
}

// ---------- Administración ----------

export async function institutionSales(user, { status } = {}) {
  await expirePending();
  const pagos = await Payment.findAll({
    where: { institutionId: user.institutionId, ...(status ? { status } : {}) },
    include: [...incluirDetalle, { model: User, as: 'user', attributes: ['id', 'displayName'] }], order: [['id', 'DESC']], limit: 200,
  });
  // Totales por moneda: lo cobrado y lo reembolsado.
  const filas = await Payment.findAll({
    where: { institutionId: user.institutionId, status: { [Op.in]: ['paid', 'refunded'] } },
    attributes: ['currency', 'status', [sequelize.fn('SUM', sequelize.col('amount')), 'total'], [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    group: ['currency', 'status'], raw: true,
  });
  const totals = {};
  for (const fila of filas) {
    totals[fila.currency] ??= { paid: 0, refunded: 0, paidCount: 0, refundedCount: 0 };
    totals[fila.currency][fila.status] = Number(fila.total);
    totals[fila.currency][`${fila.status}Count`] = Number(fila.count);
  }
  return {
    testMode: proveedor().modoPruebas, totals,
    payments: pagos.map((pago) => ({ ...pagoDto(pago), buyer: pago.user?.displayName })),
  };
}

export async function decideRefund(user, requestId, { decision, note }) {
  return sequelize.transaction(async (transaction) => {
    const solicitud = await RefundRequest.findByPk(requestId, { transaction, lock: transaction.LOCK.UPDATE });
    const pago = solicitud ? await Payment.findByPk(solicitud.paymentId, { transaction, lock: transaction.LOCK.UPDATE }) : null;
    if (!pago || pago.institutionId !== user.institutionId) throw notFound('Solicitud no encontrada.');
    if (solicitud.status !== 'pending') throw conflict('ALREADY_DECIDED', 'Esta solicitud ya se resolvió.');
    if (decision === 'reject' && !note) throw invalid('Explica el motivo según tu política de reembolso.');
    const persona = await User.findByPk(pago.userId, { transaction });
    const curso = await Course.findByPk(pago.courseId, { attributes: ['title'], transaction });
    if (decision === 'approve') {
      if (pago.status !== 'paid') throw conflict('NOT_PAID', 'El pago ya no está aprobado.');
      await proveedor(pago.provider).reembolsar(pago);
      await pago.update({ status: 'refunded', refundedAt: ahora(), refundReason: note || solicitud.reason }, { transaction });
      // Al reembolsar, la persona sale del curso (se conserva su historial).
      await Enrollment.update({ status: 'withdrawn' }, { where: { courseId: pago.courseId, studentId: pago.userId, status: 'active' }, transaction });
    }
    await solicitud.update({ status: decision === 'approve' ? 'approved' : 'rejected', decidedBy: user.id, decidedAt: ahora(), decisionNote: note || null }, { transaction });
    await recordAudit({ actor: user, action: `refund.${decision === 'approve' ? 'approved' : 'rejected'}`, resourceType: 'payment', resourceId: pago.id, metadata: note ? { note } : undefined, transaction });
    avisar(transaction, persona.email, `Tu solicitud de reembolso de «${curso.title}»`, [
      `Hola, ${persona.displayName}:`, '',
      decision === 'approve' ? 'Aprobamos tu reembolso. Saliste del curso y conservas tu historial.' : `No aprobamos tu reembolso. Motivo: ${note}`,
    ]);
    return { id: solicitud.id, status: solicitud.status, paymentStatus: pago.status };
  });
}
