// Una operación destructiva solo continúa cuando la ventana recibe una respuesta afirmativa.
let abrirConfirmacion = null;

export function registrarConfirmacion(abrir) {
  abrirConfirmacion = abrir;
  return () => { if (abrirConfirmacion === abrir) abrirConfirmacion = null; };
}

export function confirmarAccion(mensaje) {
  return abrirConfirmacion ? abrirConfirmacion(mensaje) : Promise.resolve(false);
}

// Despedida al cerrar sesión: muestra a Orbi un momento y se resuelve cuando termina.
let abrirDespedida = null;

export function registrarDespedida(abrir) {
  abrirDespedida = abrir;
  return () => { if (abrirDespedida === abrir) abrirDespedida = null; };
}

export function mostrarDespedida(nombre) {
  return abrirDespedida ? abrirDespedida(nombre) : Promise.resolve();
}

// Orbi celebra un guardado importante (crear o editar una tarea, una clase, una rúbrica…).
let abrirCelebracion = null;

export function registrarCelebracion(abrir) {
  abrirCelebracion = abrir;
  return () => { if (abrirCelebracion === abrir) abrirCelebracion = null; };
}

export function celebrarGuardado(texto) {
  abrirCelebracion?.(texto);
}
