import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SesionProvider, useSesion } from '../src/context/SesionContext.jsx';
import { useRecorrido } from '../src/hooks/useRecorrido.js';
import { api } from '../src/services/api.js';
import { llaveRecorrido, reiniciarRecorridos } from '../src/utils/recorridos.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const PRUEBA = { id: 1, role: 'student', name: 'Estudiante de prueba', isDemo: true };
const REAL = { id: 2, role: 'student', name: 'Ana', isDemo: false };

// Página mínima: muestra si el recorrido está abierto y expone las acciones de sesión.
let acciones;
function Pagina() {
  const sesion = useSesion();
  acciones = sesion;
  const { abierto, cerrar } = useRecorrido('inicio', Boolean(sesion.usuario));
  return (
    <>
      <p>{sesion.usuario ? `Usuario: ${sesion.usuario.name}` : 'Sin sesión'}</p>
      <p>{abierto ? 'Recorrido abierto' : 'Recorrido cerrado'}</p>
      <button type="button" onClick={cerrar}>Cerrar recorrido</button>
    </>
  );
}

function pintar() {
  return render(<SesionProvider><Pagina /></SesionProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.patch.mockResolvedValue({ data: {} });
  api.get.mockImplementation(async (ruta) => {
    if (ruta === '/auth/me') throw new Error('sin sesión');
    if (ruta === '/me/preferences') return { data: {} };
    throw new Error(`ruta inesperada ${ruta}`);
  });
});
afterEach(cleanup);

describe('Recorrido guiado en cada entrada de prueba', () => {
  it('reiniciarRecorridos borra solo los recorridos vistos', () => {
    localStorage.setItem(llaveRecorrido('inicio'), 'visto');
    localStorage.setItem(llaveRecorrido('curso'), 'visto');
    localStorage.setItem('mentor.preferencias', '{"tema":"oscuro"}');
    reiniciarRecorridos();
    expect(localStorage.getItem(llaveRecorrido('inicio'))).toBeNull();
    expect(localStorage.getItem(llaveRecorrido('curso'))).toBeNull();
    expect(localStorage.getItem('mentor.preferencias')).toBe('{"tema":"oscuro"}');
  });

  it('una cuenta de prueba vuelve a ver el recorrido en cada entrada, aunque ya lo hubiera cerrado', async () => {
    localStorage.setItem(llaveRecorrido('inicio'), 'visto');
    api.post.mockResolvedValue({ data: { user: PRUEBA, csrfToken: 'x' } });
    pintar();
    await screen.findByText('Sin sesión');
    await act(async () => { await acciones.entrarComoPrueba('student'); });
    expect(await screen.findByText('Recorrido abierto')).toBeTruthy();

    // Al cerrarlo se recuerda hasta la siguiente entrada.
    act(() => screen.getByRole('button', { name: 'Cerrar recorrido' }).click());
    expect(screen.getByText('Recorrido cerrado')).toBeTruthy();
    expect(localStorage.getItem(llaveRecorrido('inicio'))).toBe('visto');

    await act(async () => { await acciones.entrarComoPrueba('student'); });
    expect(localStorage.getItem(llaveRecorrido('inicio'))).toBeNull();
  });

  it('recargar la página con la sesión abierta no lo vuelve a abrir', async () => {
    localStorage.setItem(llaveRecorrido('inicio'), 'visto');
    api.get.mockImplementation(async (ruta) => {
      if (ruta === '/auth/me') return { data: { user: PRUEBA, csrfToken: 'x' } };
      return { data: {} };
    });
    pintar();
    await screen.findByText('Usuario: Estudiante de prueba');
    await waitFor(() => expect(screen.getByText('Recorrido cerrado')).toBeTruthy());
    expect(localStorage.getItem(llaveRecorrido('inicio'))).toBe('visto');
  });

  it('una cuenta real no reinicia ni abre el recorrido sola', async () => {
    localStorage.setItem(llaveRecorrido('inicio'), 'visto');
    api.post.mockResolvedValue({ data: { user: REAL, csrfToken: 'x' } });
    pintar();
    await screen.findByText('Sin sesión');
    await act(async () => { await acciones.iniciarSesion('ana@ejemplo.com', 'clave-segura'); });
    await screen.findByText('Usuario: Ana');
    expect(screen.getByText('Recorrido cerrado')).toBeTruthy();
    expect(localStorage.getItem(llaveRecorrido('inicio'))).toBe('visto');
  });
});
