import { afterEach, expect, it } from 'vitest';
import { prepararTablas } from '../src/Componentes/TablasAdaptables.jsx';

afterEach(() => { document.body.innerHTML = ''; });

it('asocia cada celda con su encabezado en tablas simples', () => {
  document.body.innerHTML = '<div class="tabla-contenedor"><table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody><tr><th>Ana</th><td>Activo</td></tr></tbody></table></div>';
  prepararTablas(document);
  const tabla = document.querySelector('table');
  expect(tabla.dataset.tarjetas).toBe('true');
  expect(tabla.querySelector('tbody th').dataset.etiqueta).toBe('Nombre');
  expect(tabla.querySelector('tbody td').dataset.etiqueta).toBe('Estado');
  expect(tabla.querySelector('tbody td').getAttribute('role')).toBe('cell');
});

it('deja intactas las tablas complejas o con controles en la cabecera', () => {
  document.body.innerHTML = '<div class="tabla-contenedor"><table><thead><tr><th colspan="2">Datos</th></tr></thead><tbody><tr><td>Uno</td><td>Dos</td></tr></tbody></table><table><thead><tr><th><button>Ordenar</button></th></tr></thead><tbody><tr><td>Uno</td></tr></tbody></table></div>';
  prepararTablas(document);
  expect([...document.querySelectorAll('table')].every((tabla) => !tabla.dataset.tarjetas)).toBe(true);
});
