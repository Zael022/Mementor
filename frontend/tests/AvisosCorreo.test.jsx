import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CasillaAviso from '../src/Componentes/CasillaAviso.jsx';
import BajaAvisos from '../src/Pages/BajaAvisos.jsx';
import Configuracion from '../src/Pages/Configuracion.jsx';
import { api } from '../src/services/api.js';
import { PREFERENCIAS_BASE } from '../src/services/preferencias.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
const sesion = { usuario: null, preferencias: null, guardarPreferencias: vi.fn(), actualizarUsuario: vi.fn() };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));
window.matchMedia = vi.fn().mockImplementation((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  vi.clearAllMocks();
  sesion.usuario = { displayName: 'Ana', email: 'ana@ejemplo.test', role: 'student' };
  sesion.preferencias = { ...PREFERENCIAS_BASE };
  sesion.guardarPreferencias.mockImplementation(async (cambios) => ({ ...sesion.preferencias, ...cambios }));
  api.get.mockResolvedValue({ data: { displayName: 'Ana', firstName: null, lastName: null, phone: null, bio: null } });
});
afterEach(cleanup);

describe('Avisos por correo (Parte F)', () => {
  it('Configuración muestra la frecuencia por categoría con los valores por defecto y guarda el cambio', async () => {
    render(<MemoryRouter><Configuracion /></MemoryRouter>);
    const seccion = await screen.findByRole('region', { name: 'Avisos por correo' });
    expect(seccion.id).toBe('avisos');
    const publicaciones = screen.getByLabelText('Publicaciones nuevas');
    expect(publicaciones.value).toBe('daily');
    expect(screen.getByLabelText('Calificaciones').value).toBe('immediate');
    fireEvent.change(publicaciones, { target: { value: 'never' } });
    await waitFor(() => expect(sesion.guardarPreferencias).toHaveBeenCalledWith({ notifyPublications: 'never' }));
  });

  it('el personal docente no ve la sección de avisos', async () => {
    sesion.usuario = { displayName: 'Doc', email: 'doc@ejemplo.test', role: 'teacher' };
    render(<MemoryRouter><Configuracion /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Perfil' });
    expect(screen.queryByRole('region', { name: 'Avisos por correo' })).toBeNull();
  });

  it('la baja pide un clic, envía el token y confirma la categoría', async () => {
    api.post.mockResolvedValue({ data: { category: 'publications', categoryName: 'Publicaciones' } });
    render(<MemoryRouter initialEntries={['/baja-avisos?token=abcdefghijklmnopqrstuvwxyz0123456789']}><BajaAvisos /></MemoryRouter>);
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Dejar de recibir estos avisos' }));
    await screen.findByText(/Ya no recibirás correos de «Publicaciones»/);
    expect(api.post).toHaveBeenCalledWith('/notifications/unsubscribe', { token: 'abcdefghijklmnopqrstuvwxyz0123456789' });
  });

  it('sin token no se puede enviar', () => {
    render(<MemoryRouter initialEntries={['/baja-avisos']}><BajaAvisos /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Dejar de recibir estos avisos' }).disabled).toBe(true);
  });

  it('la casilla de aviso tiene etiqueta y ayuda asociadas', () => {
    const alCambiar = vi.fn();
    render(<CasillaAviso activo alCambiar={alCambiar} ayuda="Se recomienda avisar." />);
    const casilla = screen.getByRole('checkbox', { name: 'Avisar a los estudiantes de este cambio' });
    expect(casilla.checked).toBe(true);
    expect(document.getElementById(casilla.getAttribute('aria-describedby')).textContent).toBe('Se recomienda avisar.');
    fireEvent.click(casilla);
    expect(alCambiar).toHaveBeenCalledWith(false);
  });
});
