import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuscadorGlobal, { accionesDeRol } from '../src/Componentes/BuscadorGlobal.jsx';

const estado = vi.hoisted(() => ({ usuario: { id: 7, role: 'student' }, consultas: [], senales: [], respuesta: null, fallo: false }));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: estado.usuario }) }));
vi.mock('../src/services/api.js', () => ({
  api: {
    get: vi.fn((ruta, { signal } = {}) => {
      estado.consultas.push(ruta);
      estado.senales.push(signal);
      if (estado.fallo) return Promise.reject(new Error('Sin conexión'));
      return Promise.resolve({ data: estado.respuesta || { courses: [], items: [] } });
    }),
  },
}));

function Ubicacion() {
  const { pathname } = useLocation();
  return <output data-testid="ruta">{pathname}</output>;
}
function mostrar() {
  return render(
    <MemoryRouter initialEntries={['/estudiante/inicio']}>
      <BuscadorGlobal />
      <Routes><Route path="*" element={<Ubicacion />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  document.documentElement.setAttribute('data-movimiento', 'reducido');
  estado.usuario = { id: 7, role: 'student' };
  estado.consultas = [];
  estado.senales = [];
  estado.respuesta = null;
  estado.fallo = false;
});
afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-movimiento'); });

describe('buscador global (componentes 07 y 08)', () => {
  it('las acciones salen de la navegación real del rol', () => {
    const rutas = accionesDeRol('student').map((accion) => accion.to);
    expect(rutas).toContain('/estudiante/plan');
    expect(rutas).toContain('/configuracion');
    expect(rutas.some((ruta) => ruta.startsWith('/admin'))).toBe(false);
    expect(accionesDeRol('institution_admin').map((accion) => accion.to)).toContain('/admin/usuarios');
  });

  it('se abre con Ctrl+K, enfoca el campo y muestra accesos rápidos con la consulta vacía', () => {
    mostrar();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const campo = screen.getByRole('combobox', { name: 'Buscar en MENTOR IA' });
    expect(document.activeElement).toBe(campo);
    const lista = screen.getByRole('listbox');
    expect(within(lista).getAllByRole('option').length).toBeGreaterThan(3);
    expect(within(lista).getByRole('option', { name: /Mi plan/ })).toBeTruthy();
    expect(estado.consultas).toHaveLength(0);
  });

  it('busca en el servidor tras 200 ms, cancela la consulta vieja y abre el resultado con el teclado', async () => {
    estado.respuesta = {
      courses: [{ id: 5, title: 'Biología', code: 'BIO' }],
      items: [{ type: 'lesson', id: 31, title: 'Biología celular', courseId: 5, courseTitle: 'Biología', draft: false }],
    };
    mostrar();
    fireEvent.click(screen.getByRole('button', { name: /^Buscar/ }));
    const campo = screen.getByRole('combobox');
    fireEvent.change(campo, { target: { value: 'bio' } });
    fireEvent.change(campo, { target: { value: 'biolo' } });
    await waitFor(() => expect(estado.consultas).toEqual(['/search?q=biolo']));
    await screen.findByRole('option', { name: /Biología celular/ });
    fireEvent.change(campo, { target: { value: 'biolog' } });
    await waitFor(() => expect(estado.consultas).toHaveLength(2));
    expect(estado.senales[0].aborted).toBe(true);

    await screen.findByRole('option', { name: /Biología celular/ });
    // Primero el curso, después el contenido.
    fireEvent.keyDown(campo, { key: 'ArrowDown' });
    expect(campo.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: /Biología celular/ }).id);
    fireEvent.keyDown(campo, { key: 'ArrowUp' });
    expect(screen.getByRole('option', { name: /BIO/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(campo, { key: 'ArrowDown' });
    fireEvent.submit(campo.closest('form'));
    expect(screen.getByTestId('ruta').textContent).toBe('/estudiante/lecciones/31');
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('Escape cierra y devuelve el foco al botón; un error se puede reintentar', async () => {
    estado.fallo = true;
    mostrar();
    fireEvent.click(screen.getByRole('button', { name: /^Buscar/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'algo' } });
    await screen.findByText(/No se pudo buscar en tus cursos/);
    estado.fallo = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('Sin resultados para «algo».');
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
      await new Promise(requestAnimationFrame);
    });
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Buscar/ }));
  });
});
