import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Login from '../src/Pages/Login.jsx';

vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: null }), rutaInicial: () => '/' }));
vi.mock('../src/Componentes/AccesoRapido.jsx', () => ({ default: () => null }));
afterEach(cleanup);

it('muestra y oculta la contraseña sin cambiar su contenido ni enviar el formulario', () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  const campo = screen.getByLabelText('Contraseña');
  fireEvent.change(campo, { target: { value: 'clave-de-prueba' } });
  expect(campo.type).toBe('password');
  const mostrar = screen.getByRole('button', { name: 'Mostrar contraseña' });
  expect(mostrar.textContent).toBe('');
  expect(mostrar.parentElement).toBe(campo.parentElement);
  fireEvent.click(mostrar);
  expect(campo.type).toBe('text');
  expect(campo.value).toBe('clave-de-prueba');
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
  expect(campo.type).toBe('password');
});
