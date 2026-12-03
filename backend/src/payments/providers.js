import { createHmac, randomBytes } from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { appUrl } from '../services/mailService.js';

// Parte J3 (ADR 0018): proveedores de pago. Por defecto, la pasarela simulada: no cobra dinero y prueba todo el flujo.
// ONVO Pay queda como adaptador apagado hasta que se abra la cuenta y se confirme que su modo de pruebas no cobra.

export function nombreProveedor() {
  return (process.env.PAYMENT_PROVIDER || 'simulado').toLowerCase();
}

// Secreto de los webhooks. En pruebas hay uno fijo; con la pasarela simulada, si falta, se deriva de JWT_SECRET.
export function secretoWebhook(proveedor = nombreProveedor()) {
  if (process.env.PAYMENT_WEBHOOK_SECRET) return process.env.PAYMENT_WEBHOOK_SECRET;
  if (process.env.NODE_ENV === 'test') return 'secreto-de-webhook-solo-para-pruebas';
  if (proveedor === 'simulado' && process.env.JWT_SECRET) return createHmac('sha256', process.env.JWT_SECRET).update('mentor-webhook-simulado').digest('hex');
  throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Los pagos no están configurados en el servidor.');
}

const simulado = {
  nombre: 'simulado',
  modoPruebas: true,
  // Crea la sesión de pago en la pasarela de pruebas. La página de pago está aparte de la app.
  async crearSesion() {
    const referencia = `sim_${randomBytes(16).toString('hex')}`;
    return { referencia, urlPago: `${appUrl()}/pasarela-de-pruebas/${referencia}` };
  },
  // En la pasarela simulada el reembolso es inmediato.
  async reembolsar() { return { ok: true }; },
};

const onvo = {
  nombre: 'onvo',
  modoPruebas: true,
  async crearSesion() {
    throw new AppError(503, 'PAYMENTS_PROVIDER_OFF', 'El adaptador de ONVO Pay no está activado. Usa PAYMENT_PROVIDER=simulado.');
  },
  async reembolsar() {
    throw new AppError(503, 'PAYMENTS_PROVIDER_OFF', 'El adaptador de ONVO Pay no está activado.');
  },
};

const PROVEEDORES = { simulado, onvo };

export function proveedor(nombre = nombreProveedor()) {
  const elegido = PROVEEDORES[nombre];
  if (!elegido) throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'El proveedor de pagos configurado no existe.');
  return elegido;
}
