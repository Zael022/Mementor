// Una operación destructiva solo continúa cuando la ventana recibe una respuesta afirmativa.
let abrirConfirmacion = null;

export function registrarConfirmacion(abrir) {
  abrirConfirmacion = abrir;
  return () => { if (abrirConfirmacion === abrir) abrirConfirmacion = null; };
}

export function confirmarAccion(mensaje) {
  return abrirConfirmacion ? abrirConfirmacion(mensaje) : Promise.resolve(false);
}
