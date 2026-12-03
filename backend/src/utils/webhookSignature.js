import { createHmac } from 'node:crypto';
import { safeEqual } from './security.js';

// Firma de webhooks: HMAC-SHA256 sobre «marca de tiempo.cuerpo», con una ventana de 5 minutos contra reenvíos viejos.
const TOLERANCIA_SEGUNDOS = 300;

export function firmar(secreto, cuerpo, segundos = Math.floor(Date.now() / 1000)) {
  const firma = createHmac('sha256', secreto).update(`${segundos}.${cuerpo}`).digest('hex');
  return `t=${segundos},v1=${firma}`;
}

export function verificarFirma(secreto, cabecera, cuerpo, ahora = Date.now()) {
  const partes = Object.fromEntries(String(cabecera || '').split(',').map((parte) => parte.trim().split('=')));
  const segundos = Number(partes.t);
  if (!segundos || !partes.v1) return false;
  if (Math.abs(ahora / 1000 - segundos) > TOLERANCIA_SEGUNDOS) return false;
  const esperada = createHmac('sha256', secreto).update(`${segundos}.${cuerpo}`).digest('hex');
  return safeEqual(esperada, partes.v1);
}
