import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LectorPdf from '../src/Componentes/lector/LectorPdf.jsx';
import Biblioteca from '../src/Pages/Biblioteca.jsx';
import LibrosDescargados from '../src/Pages/LibrosDescargados.jsx';
import { api } from '../src/services/api.js';
import { opcionesPwa } from '../pwa.config.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), upload: vi.fn(), archivo: vi.fn() } }));
const sesion = { usuario: { id: 7, role: 'student', displayName: 'Ana' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));
// pdf.js no corre en jsdom: un documento falso de 3 páginas.
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.js' }));
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  PDFWorker: class { constructor() { this.name = 'falso'; } },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 3,
      getPage: async (numero) => ({
        getViewport: ({ scale }) => ({ width: 100 * scale, height: 140 * scale }),
        render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
        getTextContent: async () => ({ items: [{ str: numero === 2 ? 'Fracciones equivalentes' : 'Otro texto' }] }),
      }),
    }),
    destroy: () => {},
  }),
}));

const LIBRO = {
  id: 3, title: 'Cuentos de la selva', authors: 'Horacio Quiroga', subject: 'Literatura', level: null, language: 'Español', year: 1918, format: 'pdf', sizeBytes: 2 * 1024 * 1024,
  coverUrl: null, license: 'public_domain', licenseName: 'Dominio público', source: 'Repositorio abierto', allowDownload: true, status: 'published', readCount: 0, downloadCount: 0, courseIds: [], mine: false,
};
const respuesta = (libros) => ({ data: { total: libros.length, page: 1, pageSize: 24, books: libros, filters: { subjects: ['Literatura'], levels: [], languages: ['Español'] }, canUpload: false, canReview: false, maxMb: 100 } });

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sesion.usuario = { id: 7, role: 'student', displayName: 'Ana' }; });
afterEach(cleanup);

describe('Biblioteca', () => {
  it('estado vacío real', async () => {
    api.get.mockResolvedValue(respuesta([]));
    render(<MemoryRouter><Biblioteca /></MemoryRouter>);
    expect(await screen.findByText('La biblioteca está vacía')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Subir libro' })).toBeNull();
  });

  it('busca y filtra en el servidor', async () => {
    api.get.mockResolvedValue(respuesta([LIBRO]));
    render(<MemoryRouter><Biblioteca /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Cuentos de la selva' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar por título, autoría o tema'), { target: { value: 'quiroga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(expect.stringContaining('q=quiroga'), expect.anything()));
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'pdf' } });
    fireEvent.click(screen.getByLabelText('Disponible sin conexión'));
    await waitFor(() => expect(api.get.mock.calls.at(-1)[0]).toMatch(/format=pdf.*offline=true|offline=true.*format=pdf/));
  });

  it('un libro de solo lectura no ofrece descarga', async () => {
    api.get.mockResolvedValue(respuesta([{ ...LIBRO, allowDownload: false }]));
    render(<MemoryRouter><Biblioteca /></MemoryRouter>);
    expect(await screen.findByText('Solo lectura en línea')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Descargar archivo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar para leer sin conexión' })).toBeNull();
  });
});

describe('Lector de PDF', () => {
  it('teclado, zoom, búsqueda y modo oscuro', async () => {
    const cambios = vi.fn();
    const { container, rerender } = render(<LectorPdf bytes={new ArrayBuffer(8)} paginaInicial={1} alCambiarPagina={cambios} />);
    expect(await screen.findByText('Página 1 de 3')).toBeTruthy();
    const hoja = screen.getByLabelText(/Página 1 del libro/);
    fireEvent.keyDown(hoja, { key: 'ArrowRight' });
    expect(await screen.findByText('Página 2 de 3')).toBeTruthy();
    fireEvent.keyDown(hoja, { key: '+' });
    expect(screen.getByText('140 %')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar en el libro'), { target: { value: 'equivalentes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText(/Aparece en las páginas/)).toBeTruthy();
    expect(cambios).toHaveBeenCalledWith(2, 3);
    rerender(<LectorPdf bytes={new ArrayBuffer(8)} oscuro alCambiarPagina={cambios} />);
    expect(container.querySelector('.lector-pdf.oscuro')).toBeTruthy();
  });
});

vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn().mockResolvedValue(true) }));

describe('Sin conexión', () => {
  it('lista los libros guardados y permite borrarlos', async () => {
    localStorage.setItem('mentor.libros.7', JSON.stringify([{ id: 3, title: 'Cuentos de la selva', authors: 'Horacio Quiroga', format: 'pdf', sizeBytes: 2097152 }]));
    const borrar = vi.fn().mockResolvedValue(true);
    globalThis.caches = { open: async () => ({ delete: borrar, match: async () => null, put: async () => {} }) };
    render(<MemoryRouter><LibrosDescargados /></MemoryRouter>);
    expect(screen.getByText('Cuentos de la selva')).toBeTruthy();
    expect(screen.getByText(/2,0 MB/)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Borrar del dispositivo' })); });
    expect(borrar).toHaveBeenCalledWith('/__libros/7/3');
    expect(await screen.findByText('No hay libros descargados')).toBeTruthy();
    delete globalThis.caches;
  });

  it('el service worker nunca guarda respuestas de la API', () => {
    expect(opcionesPwa.workbox.runtimeCaching).toEqual([]);
    expect(opcionesPwa.workbox.navigateFallbackDenylist.some((regla) => regla.test('/api/v1/me/grades'))).toBe(true);
    expect(opcionesPwa.workbox.globPatterns.join(' ')).not.toMatch(/json/);
  });
});
