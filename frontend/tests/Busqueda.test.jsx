import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AprendizInicio from '../src/Pages/AprendizInicio.jsx';
import Catalogo from '../src/Pages/Catalogo.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
const sesion = { usuario: null };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion, rutaInicial: () => '/aprendiz/inicio' }));

const CURSO = { id: 7, courseId: 3, title: 'Programación web desde cero', summary: 'HTML y CSS.', institution: 'Colegio Central', modality: 'virtual', level: 'beginner',
  language: 'es', selfPaced: true, startDate: null, priceAmount: 0, currency: 'CRC' };

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = null; });
afterEach(cleanup);

describe('Búsqueda del catálogo', () => {
  it('con IA muestra lo que entendió, la explicación y los filtros sugeridos', async () => {
    api.get.mockImplementation((ruta) => Promise.resolve(ruta.startsWith('/catalog/search')
      ? { data: { query: 'páginas web', results: [{ ...CURSO, explanation: 'Enseña HTML y CSS desde cero.', explanationSource: 'ai' }], ai: { used: true, status: 'available', keywords: ['paginas web'], suggestedFilters: { level: 'beginner' } }, hint: null } }
      : { data: [], meta: { page: 1, totalPages: 1 } }));
    render(<MemoryRouter><Catalogo /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'páginas web' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText(/entendimos «paginas web»/)).toBeTruthy();
    expect(screen.getByText('Enseña HTML y CSS desde cero.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar «Nivel inicial»' }));
    expect(api.get).toHaveBeenLastCalledWith(expect.stringContaining('level=beginner'), expect.anything());
  });

  it('al pasar de la lista a la búsqueda no se rompe con los datos anteriores', async () => {
    let soltar;
    api.get.mockImplementation((ruta) => (ruta.startsWith('/catalog/search')
      ? new Promise((resolver) => { soltar = () => resolver({ data: { query: 'web', results: [CURSO], ai: { used: false, status: 'login', keywords: [], suggestedFilters: {} }, hint: null } }); })
      : Promise.resolve({ data: [CURSO], meta: { page: 1, totalPages: 1 } })));
    render(<MemoryRouter><Catalogo /></MemoryRouter>);
    expect(await screen.findByRole('link', { name: CURSO.title })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'web' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    soltar();
    expect(await screen.findByText(/Inicia sesión con tu cuenta personal/)).toBeTruthy();
  });

  it('sin resultados lo dice y sin sesión invita a buscar con IA', async () => {
    api.get.mockImplementation((ruta) => Promise.resolve(ruta.startsWith('/catalog/search')
      ? { data: { query: 'repostería', results: [], ai: { used: false, status: 'login', keywords: [], suggestedFilters: {} }, hint: 'No encontramos cursos para esa búsqueda. Prueba con otras palabras o revisa el catálogo completo.' } }
      : { data: [], meta: { page: 1, totalPages: 1 } }));
    render(<MemoryRouter><Catalogo /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'repostería' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText(/No encontramos cursos/)).toBeTruthy();
    expect(screen.getByText(/Inicia sesión con tu cuenta personal para buscar con IA/)).toBeTruthy();
  });
});

describe('Recomendaciones del aprendiz', () => {
  it('muestra el porqué y guarda intereses', async () => {
    sesion.usuario = { role: 'learner', displayName: 'Ana', account: { emailVerified: true, guardianStatus: 'not_required' } };
    api.get.mockImplementation((ruta) => Promise.resolve({
      '/courses': { data: [] },
      '/catalog/recommendations': { data: { results: [{ ...CURSO, reason: 'Porque te interesa «Programación».' }], needsInterests: false } },
      '/me/interests': { data: { interests: ['Programación'] } },
    }[ruta.split('?')[0]]));
    api.put.mockResolvedValue({ data: { interests: ['Programación', 'Inglés'] } });
    render(<MemoryRouter><AprendizInicio /></MemoryRouter>);
    expect(await screen.findByText('Porque te interesa «Programación».')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar temas' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Inglés' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByRole('button', { name: 'Cambiar temas' });
    expect(api.put).toHaveBeenCalledWith('/me/interests', { interests: ['Programación', 'Inglés'] });
  });
});
