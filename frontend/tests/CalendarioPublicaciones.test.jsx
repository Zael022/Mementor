import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Calendario from '../src/Pages/Calendario.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { role: 'student' } }) }));

const hoy = new Date();
const enHoras = (horas) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), horas).toISOString();
const ITEMS = [
  { type: 'published', kind: 'material', id: 'material-3', itemId: 3, courseId: 1, courseTitle: 'Matemática', title: 'Guía de fracciones', at: enHoras(9), lessonId: null },
  { type: 'assignment', id: 8, courseId: 1, courseTitle: 'Matemática', title: 'Tarea 1', at: enHoras(18) },
  { type: 'session', id: 4, courseId: 1, courseTitle: 'Matemática', title: 'Repaso', at: enHoras(10) },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (ruta) => {
    if (ruta.startsWith('/me/calendar')) return { data: { courses: [{ id: 1, title: 'Matemática', startedAt: '2026-02-04T12:00:00Z' }], items: ITEMS } };
    if (ruta.startsWith('/courses')) return { data: [{ id: 1, title: 'Matemática' }] };
    return { data: [] };
  });
});
afterEach(cleanup);

const rutas = () => api.get.mock.calls.map(([ruta]) => ruta).filter((ruta) => ruta.startsWith('/me/calendar'));

describe('Calendario con publicaciones', () => {
  it('muestra lo publicado con etiqueta de texto y el mismo enlace que la búsqueda', async () => {
    render(<MemoryRouter><Calendario /></MemoryRouter>);
    const etiqueta = await screen.findByText('Publicado · Material');
    const enlace = etiqueta.closest('a');
    expect(enlace.textContent).toContain('Guía de fracciones');
    expect(enlace.getAttribute('href')).toBe('/estudiante/cursos/1?seccion=trabajo&ver=materiales');
    expect(screen.getByText('Entrega')).toBeTruthy();
    expect(screen.getByText('Clase en vivo')).toBeTruthy();
  });

  it('se pueden ocultar las publicaciones, las entregas y las clases', async () => {
    render(<MemoryRouter><Calendario /></MemoryRouter>);
    await screen.findByText('Guía de fracciones');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Publicaciones' }));
    expect(screen.queryByText('Guía de fracciones')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Entregas' }));
    expect(screen.queryByText('Tarea 1')).toBeNull();
    expect(screen.getByText('Repaso')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Admisiones' })).toBeNull();
  });

  it('vista mensual pide el mes completo y navega por mes', async () => {
    render(<MemoryRouter><Calendario /></MemoryRouter>);
    await screen.findByText('Guía de fracciones');
    fireEvent.click(screen.getByRole('button', { name: 'Mes' }));
    await waitFor(() => expect(document.querySelector('.calendario-mes')).not.toBeNull());
    const ultima = rutas().at(-1);
    const desde = new Date(new URLSearchParams(ultima.split('?')[1]).get('from'));
    const hasta = new Date(new URLSearchParams(ultima.split('?')[1]).get('to'));
    expect((hasta - desde) / 86400000).toBeGreaterThanOrEqual(28);
    expect((hasta - desde) / 86400000).toBeLessThanOrEqual(42);
    const mesActual = new Date().toLocaleDateString('es', { month: 'long', year: 'numeric' });
    expect(screen.getByText(mesActual)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    const siguiente = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });
    expect(await screen.findByText(siguiente)).toBeTruthy();
  });

  it('«Ir a fecha» e «Inicio del curso» mueven el calendario', async () => {
    render(<MemoryRouter><Calendario /></MemoryRouter>);
    await screen.findByText('Guía de fracciones');
    fireEvent.change(screen.getByLabelText('Ir a fecha'), { target: { value: '2025-07-16' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ir' }));
    await waitFor(() => expect(rutas().at(-1)).toContain('from=2025-07-1'));
    expect(screen.queryByRole('button', { name: 'Inicio del curso' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Clase'), { target: { value: '1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Inicio del curso' }));
    await waitFor(() => expect(rutas().at(-1)).toMatch(/from=2026-02-0[12]/));
  });
  it('un día lleno muestra los primeros eventos y «+N más» abre el día completo en una ventana', async () => {
    // jsdom no implementa showModal: basta con marcar el diálogo como abierto.
    HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
    const muchos = Array.from({ length: 7 }, (_, i) => ({ type: 'assignment', id: 100 + i, courseId: 1, courseTitle: 'Matemática', title: `Entrega ${i + 1}`, at: enHoras(8 + i) }));
    api.get.mockImplementation(async (ruta) => (ruta.startsWith('/me/calendar') ? { data: { courses: [], items: muchos } } : { data: [] }));
    render(<MemoryRouter><Calendario /></MemoryRouter>);
    await screen.findByText('Entrega 1');
    // Semana: 4 a la vista y el resto en la ventana del día.
    expect(screen.queryByText('Entrega 5')).toBeNull();
    const boton = screen.getByRole('button', { name: /^\+3 más/ });
    expect(boton.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(boton);
    const ventana = screen.getByRole('dialog');
    expect(within(ventana).getByText('7 eventos')).toBeTruthy();
    expect(within(ventana).getByText('Entrega 7')).toBeTruthy();
    fireEvent.click(within(ventana).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Entrega 7')).toBeNull();
    // Mes: 3 a la vista.
    fireEvent.click(screen.getByRole('button', { name: 'Mes' }));
    expect(await screen.findByRole('button', { name: /^\+4 más/ })).toBeTruthy();
    expect(screen.queryByText('Entrega 4')).toBeNull();
  });
});
