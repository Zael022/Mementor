import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Anuncios from '../src/Componentes/Anuncios.jsx';

afterEach(cleanup);

it('mantiene el contenido y permite borrar desde las opciones de la publicación', () => {
  const borrar = vi.fn();
  render(<Anuncios lista={[{ id: 4, title: 'Aviso', body: 'Contenido completo', createdAt: '2026-12-07T12:00:00Z', author: { displayName: 'Ana' } }]} alBorrar={borrar} />);
  expect(screen.getByText('Contenido completo')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Opciones de Aviso'));
  fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
  expect(borrar).toHaveBeenCalledWith(4);
});
