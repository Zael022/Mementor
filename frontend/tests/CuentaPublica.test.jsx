import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AprendizInicio from '../src/Pages/AprendizInicio.jsx';
import ConfirmarCuenta from '../src/Pages/ConfirmarCuenta.jsx';
import Registro from '../src/Pages/Registro.jsx';
import { api } from '../src/services/api.js';
import { edadEn } from '../src/utils/cuentaPublica.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn() } }));
const sesion = { usuario: null };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion, rutaInicial: () => '/' }));

const hace = (anios) => { const fecha = new Date(); fecha.setFullYear(fecha.getFullYear() - anios); fecha.setDate(fecha.getDate() - 2); return fecha.toISOString().slice(0, 10); };
const llenar = (etiqueta, valor) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = null; });
afterEach(cleanup);

describe('Edad', () => {
  it('cuenta el cumpleaños', () => {
    expect(edadEn('2010-12-03', new Date(2026, 11, 2))).toBe(15);
    expect(edadEn('2010-12-02', new Date(2026, 11, 2))).toBe(16);
    expect(edadEn('')).toBeNull();
  });
});

describe('Registro', () => {
  it('menores de 13 no pueden enviar el formulario', () => {
    render(<MemoryRouter><Registro /></MemoryRouter>);
    llenar('Fecha de nacimiento', hace(11));
    expect(screen.getByText(/mayores de 13 años/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear cuenta' }).disabled).toBe(true);
  });

  it('de 13 a 17 pide el correo de la persona responsable y lo envía', async () => {
    api.post.mockResolvedValue({ data: { message: 'Si los datos son correctos, te enviamos un correo.' } });
    render(<MemoryRouter><Registro /></MemoryRouter>);
    expect(screen.queryByLabelText('Correo de tu persona responsable')).toBeNull();
    llenar('Nombre para mostrar', 'Ana');
    llenar('Correo', 'ana@prueba.test');
    llenar('Contraseña', 'Clave-Segura-2026');
    llenar('Repite la contraseña', 'Clave-Segura-2026');
    llenar('Fecha de nacimiento', hace(15));
    llenar('Correo de tu persona responsable', 'familia@prueba.test');
    fireEvent.click(screen.getByLabelText(/términos y condiciones/));
    fireEvent.click(screen.getByLabelText(/política de privacidad/));
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText('Si los datos son correctos, te enviamos un correo.')).toBeTruthy();
    const [ruta, cuerpo] = api.post.mock.calls[0];
    expect(ruta).toBe('/auth/register');
    expect(cuerpo).toMatchObject({ email: 'ana@prueba.test', guardianEmail: 'familia@prueba.test', acceptTerms: true, acceptPrivacy: true, website: '' });
    expect(cuerpo).not.toHaveProperty('confirmacion');
    expect(typeof cuerpo.startedAt).toBe('number');
    expect(screen.getByText(/autorización para matricularte/)).toBeTruthy();
  });

  it('avisa si las contraseñas no coinciden sin llamar al servidor', async () => {
    render(<MemoryRouter><Registro /></MemoryRouter>);
    llenar('Nombre para mostrar', 'Ana');
    llenar('Correo', 'ana@prueba.test');
    llenar('Contraseña', 'Clave-Segura-2026');
    llenar('Repite la contraseña', 'Otra-Clave-2026');
    llenar('Fecha de nacimiento', hace(30));
    fireEvent.click(screen.getByLabelText(/términos y condiciones/));
    fireEvent.click(screen.getByLabelText(/política de privacidad/));
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('Confirmar cuenta', () => {
  it('pide un clic y avisa si falta la persona responsable', async () => {
    api.post.mockResolvedValue({ data: { verified: true, guardianPending: true } });
    render(<MemoryRouter initialEntries={['/confirmar-cuenta?token=abc']}><ConfirmarCuenta /></MemoryRouter>);
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar mi cuenta' }));
    expect(await screen.findByText(/quedó activa/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/auth/register/verify', { token: 'abc' });
    expect(screen.getByText(/no matricularte en cursos/)).toBeTruthy();
  });
});

describe('Inicio de aprendizaje personal', () => {
  it('estado vacío real, sin cursos de ejemplo', async () => {
    api.get.mockResolvedValue({ data: [] });
    sesion.usuario = { role: 'learner', displayName: 'Ana', account: { emailVerified: true, guardianStatus: 'not_required' } };
    render(<MemoryRouter><AprendizInicio /></MemoryRouter>);
    expect(await screen.findByText('Todavía no estás en ningún curso')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver el catálogo' }).getAttribute('href')).toBe('/catalogo');
    expect(screen.queryByText(/persona responsable/)).toBeNull();
  });

  it('con autorización pendiente permite reenviar la solicitud', async () => {
    api.post.mockResolvedValue({ data: { sent: true } });
    api.get.mockResolvedValue({ data: [] });
    sesion.usuario = { role: 'learner', displayName: 'Ana', account: { emailVerified: true, guardianStatus: 'pending' } };
    render(<MemoryRouter><AprendizInicio /></MemoryRouter>);
    llenar('Correo de tu persona responsable', 'familia@prueba.test');
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar la solicitud' }));
    expect(await screen.findByText('Enviamos un enlace nuevo a familia@prueba.test.')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/auth/guardian/resend', { guardianEmail: 'familia@prueba.test' });
  });
});
