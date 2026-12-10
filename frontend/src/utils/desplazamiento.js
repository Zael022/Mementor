// Marca durante un momento el elemento que se está desplazando para que su barra se vea más (componente 51).
// No toca el desplazamiento en sí: solo un atributo que lee la hoja de estilos.
const ESPERA_MS = 900;

export function activarDesplazamientoAdaptativo(documento = document) {
  const temporizadores = new WeakMap();
  const alDesplazar = (evento) => {
    const elemento = evento.target === documento ? documento.documentElement : evento.target;
    if (!(elemento instanceof Element)) return;
    if (!elemento.hasAttribute('data-desplazando')) elemento.setAttribute('data-desplazando', '');
    clearTimeout(temporizadores.get(elemento));
    temporizadores.set(elemento, setTimeout(() => elemento.removeAttribute('data-desplazando'), ESPERA_MS));
  };
  documento.addEventListener('scroll', alDesplazar, { capture: true, passive: true });
  return () => documento.removeEventListener('scroll', alDesplazar, { capture: true });
}
