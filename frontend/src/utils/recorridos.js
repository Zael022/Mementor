// Memoria local de los recorridos guiados ya vistos (solo se usa con cuentas de prueba).
const PREFIJO = 'mentor.recorrido.';

export const llaveRecorrido = (clave) => `${PREFIJO}${clave}`;

// Olvida qué recorridos ya se vieron, para que vuelvan a abrirse solos en la siguiente página.
export function reiniciarRecorridos() {
  try {
    Object.keys(localStorage).filter((llave) => llave.startsWith(PREFIJO)).forEach((llave) => localStorage.removeItem(llave));
  } catch { /* sin almacenamiento: los recorridos ya se muestran siempre */ }
}
