import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Catalogo from '../src/Pages/Catalogo.jsx';
import CatalogoCurso from '../src/Pages/CatalogoCurso.jsx';
import { api } from '../src/services/api.js';
import { textoPrecio } from '../src/utils/catalogo.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn() } }));
const sesion = { usuario: null };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion, rutaInicial: () => '/aprendiz/inicio' }));

const TARJETA = {
  id: 7, courseId: 3, title: 'Fracciones para todas las personas', summary: 'Repasa fracciones desde cero.', institution: 'Colegio Central',
  modality: 'virtual', level: 'beginner', language: 'es', selfPaced: true, startDate: null, durationHours: 12, priceAmount: 0, currency: 'CRC', seatsLeft: 4,
};
const DETALLE = {
  ...TARJETA, description: 'Descripción del curso.', objectives: 'Sumar fracciones.', targetAudience: 'Personas adultas.', requirements: null,
  endDate: null, capacity: 10, refundPolicy: null, campus: null, teachers: ['Docente Uno'],
  syllabus: [{ title: 'Fracciones básicas', topics: ['Qué es una fracción'] }], viewer: { enrolled: false, canEnroll: false, reason: 'login' },
};
const enRuta = (elemento, ruta = '/catalogo/7') => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path="/catalogo/:id" element={elemento} /><Route path="/catalogo" element={elemento} /><Route path="/aprendiz/cursos/:id" element={<p>Dentro del curso</p>} /></Routes></MemoryRouter>);

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = null; });
afterEach(cleanup);

describe('Precio', () => {
  it('gratis o con moneda', () => {
    expect(textoPrecio(0, 'CRC')).toBe('Gratis');
    expect(textoPrecio(15000, 'CRC')).toMatch(/15\s?000/);
    expect(textoPrecio(25, 'USD')).toMatch(/25/);
  });
});

describe('Catálogo', () => {
  it('estado vacío real cuando no hay cursos', async () => {
    api.get.mockResolvedValue({ data: [], meta: { page: 1, totalPages: 1 } });
    enRuta(<Catalogo />, '/catalogo');
    expect(await screen.findByText('Aún no hay cursos abiertos')).toBeTruthy();
  });

  it('muestra tarjetas y filtra por precio', async () => {
    api.get.mockResolvedValue({ data: [TARJETA], meta: { page: 1, totalPages: 1 } });
    enRuta(<Catalogo />, '/catalogo');
    expect(await screen.findByRole('link', { name: TARJETA.title })).toBeTruthy();
    expect(screen.getByText('Gratis', { selector: '.precio-catalogo' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Precio'), { target: { value: 'free' } });
    expect(api.get).toHaveBeenLastCalledWith(expect.stringContaining('price=free'), expect.anything());
  });
});

describe('Página del curso', () => {
  it('sin sesión invita a entrar y muestra solo el temario', async () => {
    api.get.mockResolvedValue({ data: DETALLE });
    enRuta(<CatalogoCurso />);
    expect(await screen.findByRole('heading', { name: TARJETA.title })).toBeTruthy();
    expect(screen.getByText('Qué es una fracción')).toBeTruthy();
    expect(screen.getByText(/Inicia sesión con tu cuenta personal/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Matricularme' })).toBeNull();
  });

  it('con cuenta personal se matricula y entra al curso', async () => {
    sesion.usuario = { role: 'learner' };
    api.get.mockResolvedValue({ data: { ...DETALLE, viewer: { enrolled: false, canEnroll: true, reason: null } } });
    api.post.mockResolvedValue({ data: { courseId: 3 } });
    enRuta(<CatalogoCurso />);
    fireEvent.click(await screen.findByRole('button', { name: 'Matricularme' }));
    expect(await screen.findByText('Dentro del curso')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/catalog/7/enroll');
  });

  it('un curso con precio abre la pasarela', async () => {
    sesion.usuario = { role: 'learner' };
    api.get.mockResolvedValue({ data: { ...DETALLE, priceAmount: 15000, viewer: { enrolled: false, canEnroll: true, reason: null, needsPayment: true, payer: 'self' } } });
    api.post.mockResolvedValue({ data: { payment: 'abc', checkoutUrl: `${window.location.origin}/pasarela-de-pruebas/sim_1`, sentToGuardian: false } });
    render(<MemoryRouter initialEntries={['/catalogo/7']}><Routes><Route path="/catalogo/:id" element={<CatalogoCurso />} /><Route path="/pasarela-de-pruebas/:ref" element={<p>Pasarela</p>} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /^Pagar/ }));
    expect(await screen.findByText('Pasarela')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/catalog/7/checkout');
  });

  it('menor de edad: el enlace va a su persona responsable', async () => {
    sesion.usuario = { role: 'learner' };
    api.get.mockResolvedValue({ data: { ...DETALLE, priceAmount: 15000, viewer: { enrolled: false, canEnroll: true, reason: null, needsPayment: true, payer: 'guardian' } } });
    api.post.mockResolvedValue({ data: { payment: 'abc', sentToGuardian: true } });
    enRuta(<CatalogoCurso />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir el pago a mi persona responsable' }));
    expect(await screen.findByText(/Enviamos el enlace de pago a tu persona responsable/)).toBeTruthy();
  });
});
