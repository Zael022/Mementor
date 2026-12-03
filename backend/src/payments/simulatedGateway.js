import { randomBytes } from 'node:crypto';
import { Course, Institution, Payment } from '../models/index.js';
import { handleWebhook } from '../services/paymentService.js';
import { AppError, invalid, notFound } from '../utils/AppError.js';
import { firmar } from '../utils/webhookSignature.js';
import { secretoWebhook } from './providers.js';

// Parte J3: pasarela de pruebas. Se comporta como un proveedor externo:
// muestra su propia página de pago, decide con tarjetas de prueba y avisa a MENTOR con un webhook firmado.
// Los números de tarjeta no se guardan ni se registran en ningún lado.

export const TARJETAS_DE_PRUEBA = {
  '4242424242424242': { resultado: 'aprobada' },
  '4000000000000002': { resultado: 'rechazada', motivo: 'Fondos insuficientes (tarjeta de prueba).' },
};
const REINTENTOS = 3;

async function sesion(referencia) {
  const pago = await Payment.findOne({
    where: { provider: 'simulado', providerRef: referencia },
    include: [{ model: Course, as: 'course', attributes: ['title'] }, { model: Institution, as: 'institution', attributes: ['name'] }],
  });
  if (!pago) throw notFound('Sesión de pago no encontrada.');
  return pago;
}

// Lo que muestra la página de pago: comercio, concepto, monto y estado. Nada de la persona que compra.
export async function getSession(referencia) {
  const pago = await sesion(referencia);
  const vencida = pago.status === 'pending' && pago.expiresAt <= new Date();
  return {
    merchant: pago.institution.name, description: pago.course.title, amount: Number(pago.amount), currency: pago.currency,
    status: vencida ? 'expired' : pago.status, expiresAt: pago.expiresAt, testMode: true,
    // A dónde vuelve la persona para intentar de nuevo (la ficha pública del curso).
    returnPath: `/catalogo/${pago.listingId}`,
    testCards: Object.entries(TARJETAS_DE_PRUEBA).map(([numero, datos]) => ({ number: numero.replace(/(\d{4})(?=\d)/g, '$1 '), result: datos.resultado })),
  };
}

// Envía el evento a MENTOR con reintentos, como haría un proveedor real.
async function entregar(evento) {
  const cuerpo = JSON.stringify(evento);
  let ultimoError;
  for (let intento = 0; intento < REINTENTOS; intento += 1) {
    try {
      return await handleWebhook('simulado', cuerpo, firmar(secretoWebhook('simulado'), cuerpo));
    } catch (error) {
      ultimoError = error;
      if (error instanceof AppError && error.status < 500) throw error;
    }
  }
  throw ultimoError;
}

export async function pay(referencia, numeroTarjeta) {
  const pago = await sesion(referencia);
  if (pago.status !== 'pending' || pago.expiresAt <= new Date()) throw new AppError(409, 'SESSION_CLOSED', 'Esta sesión de pago ya no está abierta.');
  const tarjeta = TARJETAS_DE_PRUEBA[String(numeroTarjeta || '').replace(/\D/g, '')];
  if (!tarjeta) throw invalid('Usa una de las tarjetas de prueba: en este modo no se aceptan tarjetas reales.');
  const aprobada = tarjeta.resultado === 'aprobada';
  const resultado = await entregar({
    id: `evt_${randomBytes(12).toString('hex')}`,
    type: aprobada ? 'payment.succeeded' : 'payment.failed',
    data: { reference: referencia, ...(aprobada ? {} : { reason: tarjeta.motivo }) },
  });
  return { result: tarjeta.resultado, reason: tarjeta.motivo ?? null, status: resultado.status ?? null };
}
