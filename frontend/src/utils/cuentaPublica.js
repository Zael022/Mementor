// Parte J1: reglas de edad de las cuentas personales (las mismas que valida el servidor).
export const EDAD_MINIMA = 13;
export const MAYORIA = 18;

// Edad cumplida en una fecha dada, sin depender de la zona horaria.
export function edadEn(fechaNacimiento, hoy = new Date()) {
  const [anio, mes, dia] = String(fechaNacimiento).split('-').map(Number);
  if (!anio || !mes || !dia) return null;
  let edad = hoy.getFullYear() - anio;
  const mesActual = hoy.getMonth() + 1;
  if (mesActual < mes || (mesActual === mes && hoy.getDate() < dia)) edad -= 1;
  return edad;
}
