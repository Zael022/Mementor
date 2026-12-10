import { useEffect } from 'react';

// Solo convierte tablas simples: las tablas con encabezados complejos conservan su desplazamiento.
export function prepararTablas(raiz) {
  for (const tabla of raiz.querySelectorAll('.tabla-contenedor table, .tabla-desplazable table')) {
    if (tabla.closest('.tabla-progreso')) continue;
    const cabeceras = [...tabla.querySelectorAll(':scope > thead > tr')];
    const filas = [...tabla.querySelectorAll(':scope > tbody > tr')];
    const columnas = cabeceras[0] ? [...cabeceras[0].children] : [];
    const simple = cabeceras.length === 1 && columnas.length > 0 && !cabeceras[0].querySelector('button, input, select, a')
      && [...columnas, ...filas.flatMap((fila) => [...fila.children])].every((celda) => celda.colSpan <= 1 && celda.rowSpan <= 1)
      && filas.every((fila) => fila.children.length === columnas.length);
    if (!simple) { delete tabla.dataset.tarjetas; continue; }
    tabla.dataset.tarjetas = 'true';
    tabla.setAttribute('role', 'table');
    for (const grupo of tabla.querySelectorAll(':scope > thead, :scope > tbody')) grupo.setAttribute('role', 'rowgroup');
    for (const fila of [...cabeceras, ...filas]) fila.setAttribute('role', 'row');
    for (const cabecera of columnas) cabecera.setAttribute('role', 'columnheader');
    for (const fila of filas) [...fila.children].forEach((celda, indice) => {
      celda.dataset.etiqueta = columnas[indice].textContent.trim();
      celda.setAttribute('role', celda.tagName === 'TH' ? 'rowheader' : 'cell');
    });
  }
}

export default function TablasAdaptables() {
  useEffect(() => {
    let cuadro = 0;
    const revisar = () => {
      if (cuadro) return;
      cuadro = requestAnimationFrame(() => { cuadro = 0; prepararTablas(document); });
    };
    revisar();
    const observador = new MutationObserver(revisar);
    observador.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => { observador.disconnect(); cancelAnimationFrame(cuadro); };
  }, []);
  return null;
}
