import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BuscadorCurso from '../src/Componentes/BuscadorCurso.jsx';
import { api } from '../src/services/api.js';
import { partesResaltadas, terminosDe } from '../src/utils/busqueda.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn() },
}));

const OPCIONES = { modules: [{ id: 1, title: 'Funciones' }], topics: [{ id: 2, moduleId: 1, title: 'Lineales' }], authors: [{ id: 9, name: 'Ana Docente' }], courseStart: '2026-02-02', timeZone: 'America/Costa_Rica' };
const RESULTADO = {
  data: [
    { type: 'lesson', id: 5, title: 'Función lineal', snippet: 'La función <img src=x onerror=alert(1)> crece', publishedAt: '2026-03-01T15:00:00Z', draft: false, moduleTitle: 'Funciones', topicTitle: 'Lineales', author: null },
    { type: 'announcement', id: 7, title: 'Aviso de funciones', snippet: '', publishedAt: '2026-03-02T15:00:00Z', draft: false, author: { id: 9, name: 'Ana Docente' } },
  ],
  meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
  counts: { lesson: 1, announcement: 1 },
  options: OPCIONES,
};

let ubicacion;
function Espia() { ubicacion = useLocation(); return null; }
function pintar(entrada = '/curso') {
  return render(
    <MemoryRouter initialEntries={[entrada]}>
      <Routes><Route path="*" element={<><BuscadorCurso cursoId={3} rol="student" /><Espia /></>} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (ruta) => {
    if (ruta.includes('/sessions')) return { data: [{ id: 4, title: 'Repaso', startsAt: '2026-03-03T16:00:00Z' }] };
    if (ruta.includes('/search')) return RESULTADO;
    throw new Error(ruta);
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Búsqueda del curso', () => {
  it('resalta sin tildes ni mayúsculas y nunca interpreta HTML', () => {
    expect(terminosDe('FUNCIÓN  lineal')).toEqual(['funcion', 'lineal']);
    const partes = partesResaltadas('La Función crece', ['funcion']);
    expect(partes.filter((parte) => parte.marca).map((parte) => parte.texto)).toEqual(['Función']);
  });

  it('es un formulario de búsqueda con etiqueta y el atajo «/» enfoca la barra', () => {
    pintar();
    expect(screen.getByRole('search')).toBeTruthy();
    const barra = screen.getByLabelText('Buscar en el curso');
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(barra);
  });

  it('espera 300 ms al escribir, guarda la búsqueda en la URL y muestra resultados agrupados', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pintar();
    fireEvent.change(screen.getByLabelText('Buscar en el curso'), { target: { value: 'función' } });
    expect(api.get.mock.calls.some(([ruta]) => ruta.includes('/search'))).toBe(false);
    await act(async () => { vi.advanceTimersByTime(310); });
    await waitFor(() => expect(ubicacion.search).toContain('bq=funci'));
    expect(await screen.findByText('2 resultados')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Lecciones' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Anuncios' })).toBeTruthy();
    const enlace = screen.getAllByRole('link').find((elemento) => elemento.textContent.includes('Función lineal'));
    expect(enlace.getAttribute('href')).toBe('/estudiante/lecciones/5');
    // El HTML del fragmento se muestra como texto: no se crea ninguna imagen.
    expect(document.querySelector('.buscador-curso img')).toBeNull();
    expect(screen.getByText(/onerror=alert/)).toBeTruthy();
    expect(document.querySelectorAll('mark').length).toBeGreaterThan(0);
  });

  it('los filtros viajan en la URL y se envían al servidor; «Limpiar filtros» los quita', async () => {
    pintar('/curso?btipos=lesson&bdesde=2026-03-01&bhasta=2026-03-31&bclase=4&borden=oldest');
    await waitFor(() => expect(api.get.mock.calls.some(([ruta]) => ruta.includes('/search?'))).toBe(true));
    const ruta = api.get.mock.calls.find(([r]) => r.includes('/search?'))[0];
    expect(ruta).toContain('types=lesson');
    expect(ruta).toContain('from=2026-03-01');
    expect(ruta).toContain('to=2026-03-31');
    expect(ruta).toContain('sessionId=4');
    expect(ruta).toContain('order=oldest');
    expect(screen.getByRole('button', { name: /^Lecciones/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(await screen.findByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(ubicacion.search).toBe(''));
  });

  it('el atajo «Inicio del curso» usa la fecha de inicio del curso', async () => {
    pintar('/curso?bq=funcion');
    fireEvent.click(await screen.findByRole('button', { name: 'Inicio del curso' }));
    await waitFor(() => expect(ubicacion.search).toContain('bdesde=2026-02-02'));
    expect(ubicacion.search).toContain('bhasta=2026-02-15');
  });

  it('sin resultados explica qué hacer', async () => {
    api.get.mockImplementation(async (ruta) => (ruta.includes('/search') ? { ...RESULTADO, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 }, counts: {} } : { data: [] }));
    pintar('/curso?bq=nada');
    expect(await screen.findByText(/No encontramos nada con «nada»/)).toBeTruthy();
  });
});
