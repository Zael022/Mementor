// Parte J2: textos del catálogo público.
export const NIVELES = { beginner: 'Inicial', intermediate: 'Intermedio', advanced: 'Avanzado' };
export const MODALIDADES = { virtual: 'Virtual', in_person: 'Presencial', hybrid: 'Híbrido' };
export const IDIOMAS = { es: 'Español', en: 'Inglés' };
// Parte J3: estados de un pago.
export const ESTADOS_PAGO = { pending: 'Pendiente', paid: 'Pagado', failed: 'Rechazado', refunded: 'Reembolsado', expired: 'Vencido' };
export const ESTADOS_REEMBOLSO = { pending: 'En revisión', approved: 'Aprobado', rejected: 'Rechazado' };

export const ESTADOS_FICHA = { draft: 'Borrador', pending: 'En revisión', published: 'Publicada', rejected: 'Con cambios pedidos', hidden: 'Oculta por la plataforma' };

// Precio legible: «Gratis» o el monto con su moneda.
export function textoPrecio(monto, moneda) {
  if (!Number(monto)) return 'Gratis';
  return new Intl.NumberFormat('es-CR', { style: 'currency', currency: moneda, maximumFractionDigits: moneda === 'CRC' ? 0 : 2 }).format(Number(monto));
}

// Por qué no se puede matricular (o qué falta), según lo que responde el servidor.
export const MOTIVOS = {
  login: 'Inicia sesión con tu cuenta personal para matricularte.',
  role: 'Los cursos del catálogo se toman con una cuenta personal, aparte de la de tu institución.',
  guardian: 'Tu persona responsable todavía no autorizó tu cuenta.',
  full: 'El curso ya no tiene cupos.',
};
