import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import NavegacionInferior from '../src/Componentes/NavegacionInferior.jsx';

afterEach(cleanup);

it('ofrece accesos para estudiantes y marca la página actual', () => {
  render(<MemoryRouter initialEntries={['/pendientes']}><NavegacionInferior rol="student" /></MemoryRouter>);
  expect(screen.getByRole('navigation', { name: 'Accesos principales' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Pendientes' }).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Clases' }).getAttribute('href')).toBe('/estudiante/cursos');
});

it('adapta los enlaces al docente y no muestra navegación a roles no definidos', () => {
  const vista = render(<MemoryRouter><NavegacionInferior rol="teacher" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Por revisar' }).getAttribute('href')).toBe('/pendientes');
  vista.rerender(<MemoryRouter><NavegacionInferior rol="auditor" /></MemoryRouter>);
  expect(screen.queryByRole('navigation', { name: 'Accesos principales' })).toBeNull();
});
