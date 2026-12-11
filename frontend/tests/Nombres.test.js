import { expect, it } from 'vitest';
import { nombreVisible } from '../src/utils/nombres.js';

it('usa nombres reales y no presenta correos ni identificadores de revisión como nombres', () => {
  expect(nombreVisible('Ana Rojas', 'ana@example.test')).toBe('Ana Rojas');
  expect(nombreVisible('ana@example.test', '', '')).toBe('');
  expect(nombreVisible('revisor+docente (Docente)', '', 'Docente')).toBe('Docente');
  expect(nombreVisible('revisor42 (Docente)', '', 'Docente')).toBe('Docente');
  expect(nombreVisible('Ana', 'ana@example.test')).toBe('Ana');
  expect(nombreVisible('andreas (Docente)', 'andreas@example.test', '')).toBe('');
});
