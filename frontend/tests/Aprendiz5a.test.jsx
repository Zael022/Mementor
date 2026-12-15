import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RecorridoGuiado from '../src/Componentes/RecorridoGuiado.jsx';
import AprendizDiagnostico from '../src/Pages/AprendizDiagnostico.jsx';
import AprendizRuta from '../src/Pages/AprendizRuta.jsx';
import BaseConocimiento from '../src/Pages/BaseConocimiento.jsx';
import Tarjetas from '../src/Pages/Tarjetas.jsx';

// Fase 5a: recorrido con pausa, diagnóstico, ruta, tarjetas y base personal con la API simulada.
const { estado, responder } = vi.hoisted(() => {
  const estado = { respuestas: {}, llamadas: [] };
  const responder = (metodo) => (ruta, cuerpo) => {
    estado.llamadas.push({ metodo, ruta, cuerpo });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`];
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta ?? { data: [] });
  };
  return { estado, responder };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { id: 1, role: 'learner' }, preferencias: {} }) }));
vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn(() => Promise.resolve(true)) }));

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; });
afterEach(cleanup);
const ultima = (metodo) => estado.llamadas.filter((llamada) => llamada.metodo === metodo).at(-1);
const conRuta = (ruta, patron, elemento) => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path={patron} element={elemento} /></Routes></MemoryRouter>);

const DIAG = { id: 7, topic: 'Python', status: 'in_progress', answered: 2, maxQuestions: 8, currentDifficulty: 2, history: [], summary: null };

describe('Recorrido de bienvenida', () => {
  it('distingue pausar (Escape), saltar y terminar, y avisa el paso según la lista completa', async () => {
    const pasos = [{ objetivo: '#a', titulo: 'Uno', texto: 'Paso uno.' }, { objetivo: '#b', titulo: 'Dos', texto: 'Paso dos.' }];
    const alPausar = vi.fn();
    const alSaltar = vi.fn();
    const alCambiarPaso = vi.fn();
    render(<><div id="a">A</div><div id="b">B</div>
      <RecorridoGuiado pasos={pasos} abierto indiceInicial={1} conProgreso alCambiarPaso={alCambiarPaso} alPausar={alPausar} alSaltar={alSaltar} alCerrar={vi.fn()} /></>);
    expect(await screen.findByRole('dialog', { name: 'Dos' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Avance del recorrido' })).toBeTruthy();
    expect(alCambiarPaso).toHaveBeenCalledWith(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(alPausar).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'Saltar recorrido' }));
    expect(alSaltar).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();
  });
});

describe('Diagnóstico del aprendiz', () => {
  it('responde «No lo sé», muestra la respuesta esperada y pasa a la siguiente', async () => {
    estado.respuestas['GET /me/learning/diagnostics/7'] = { data: { ...DIAG, current: { id: 31, type: 'single', difficulty: 2, skill: 'Variables', stem: '¿Qué guarda una variable?', options: ['Un valor', 'Un archivo', 'Una red'] } } };
    estado.respuestas['POST /me/learning/diagnostics/7/items/31/answer'] = { data: { feedback: { itemId: 31, outcome: 'unknown', type: 'single', correct: 0, explanation: 'Guarda un valor.' }, diagnostic: { ...DIAG, answered: 3 } } };
    conRuta('/aprendiz/diagnosticos/7', '/aprendiz/diagnosticos/:id', <AprendizDiagnostico />);
    expect(await screen.findByRole('group', { name: '¿Qué guarda una variable?' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Avance del diagnóstico' }).getAttribute('aria-valuenow')).toBe('25');
    expect(screen.getByRole('button', { name: 'Responder' }).disabled).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'No lo sé' })); });
    expect(ultima('POST').cuerpo).toEqual({ dontKnow: true });
    expect(screen.getByText('Un valor')).toBeTruthy();
    expect(screen.getByText('Guarda un valor.')).toBeTruthy();
    const antes = estado.llamadas.filter((llamada) => llamada.metodo === 'GET').length;
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente pregunta' }));
    await waitFor(() => expect(estado.llamadas.filter((llamada) => llamada.metodo === 'GET').length).toBe(antes + 1));
  });

  it('una abierta muestra la referencia y pide autoevaluación', async () => {
    estado.respuestas['GET /me/learning/diagnostics/7'] = { data: { ...DIAG, current: { id: 32, type: 'open', difficulty: 1, skill: 'Funciones', stem: '¿Para qué sirve una función?', options: null }, pendingFeedback: { reference: 'Para reutilizar código.', explanation: null } } };
    estado.respuestas['POST /me/learning/diagnostics/7/items/32/self'] = { data: { feedback: { itemId: 32, outcome: 'partial', type: 'open', correct: 'Para reutilizar código.' }, diagnostic: DIAG } };
    conRuta('/aprendiz/diagnosticos/7', '/aprendiz/diagnosticos/:id', <AprendizDiagnostico />);
    expect(await screen.findByText('Para reutilizar código.')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'En parte' })); });
    expect(ultima('POST')).toMatchObject({ ruta: '/me/learning/diagnostics/7/items/32/self', cuerpo: { outcome: 'partial' } });
  });

  it('en pausa ofrece retomar sin perder lo respondido', async () => {
    estado.respuestas['GET /me/learning/diagnostics/7'] = { data: { ...DIAG, status: 'paused', current: null } };
    estado.respuestas['PATCH /me/learning/diagnostics/7'] = { data: { ...DIAG } };
    conRuta('/aprendiz/diagnosticos/7', '/aprendiz/diagnosticos/:id', <AprendizDiagnostico />);
    const retomar = await screen.findByRole('button', { name: 'Retomar el diagnóstico' });
    await act(async () => { fireEvent.click(retomar); });
    expect(ultima('PATCH').cuerpo).toEqual({ status: 'in_progress' });
  });
});

describe('Ruta de aprendizaje', () => {
  const RUTA = {
    id: 3, title: 'Python para automatizar', topic: 'Python', status: 'active', generatedBy: 'ai', progress: { done: 0, total: 2, percent: 0 },
    steps: [
      { id: 11, position: 1, kind: 'course', title: 'Toma el curso', detail: null, minutes: 600, aiGenerated: false, status: 'pending', course: { id: 5, title: 'Python desde cero', listingId: 9, enrolled: false } },
      { id: 12, position: 2, kind: 'exercise', title: 'Practica condiciones', detail: 'Diez ejercicios.', minutes: 30, aiGenerated: true, status: 'pending', course: null },
    ],
  };
  it('distingue lo sugerido por la IA, enlaza el curso real y se edita', async () => {
    estado.respuestas['GET /me/learning/routes/3'] = { data: RUTA };
    estado.respuestas['PATCH /me/learning/routes/3/steps/12'] = { data: { ...RUTA, progress: { done: 1, total: 2, percent: 50 }, steps: [RUTA.steps[0], { ...RUTA.steps[1], status: 'done' }] } };
    estado.respuestas['PUT /me/learning/routes/3/order'] = { data: { ...RUTA, steps: [...RUTA.steps].reverse() } };
    conRuta('/aprendiz/rutas/3', '/aprendiz/rutas/:id', <AprendizRuta />);
    expect((await screen.findByRole('link', { name: 'Ver «Python desde cero» en el catálogo' })).getAttribute('href')).toBe('/catalogo/9');
    expect(screen.getAllByText('Sugerido por IA')).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar como hecho : Practica condiciones' })); });
    expect(ultima('PATCH').cuerpo).toEqual({ status: 'done' });
    expect(screen.getByRole('progressbar', { name: 'Avance de la ruta' }).getAttribute('aria-valuenow')).toBe('50');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Bajar Toma el curso' })); });
    expect(ultima('PUT').cuerpo).toEqual({ order: [12, 11] });
  });
});

describe('Tarjetas de estudio', () => {
  it('repasa: muestra la respuesta y guarda la nota', async () => {
    estado.respuestas['GET /me/flashcards/decks'] = { data: [{ id: 1, title: 'Biología', cards: 2, due: 1 }] };
    estado.respuestas['GET /me/flashcards/due'] = { data: { cards: [{ id: 40, front: '¿Dónde ocurre la fotosíntesis?', back: 'En los cloroplastos.', status: 'new', aiGenerated: true }], total: 1 } };
    estado.respuestas['POST /me/flashcards/40/review'] = { data: { id: 40, scheduledDays: 3 } };
    render(<MemoryRouter><Tarjetas /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Repasar todo lo de hoy (1)' }));
    expect(await screen.findByText('¿Dónde ocurre la fotosíntesis?')).toBeTruthy();
    expect(screen.queryByText('En los cloroplastos.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar la respuesta' }));
    expect(screen.getByText('En los cloroplastos.')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Bien: La recordé' })); });
    expect(ultima('POST').cuerpo).toEqual({ grade: 3 });
    expect(screen.getByRole('heading', { name: '¡Repaso terminado!' })).toBeTruthy();
  });
});

describe('Base de conocimiento personal', () => {
  it('apagada solo informa; encendida responde con sus fuentes', async () => {
    estado.respuestas['GET /me/knowledge'] = { data: { enabled: false, documents: [], usage: null } };
    const { unmount } = render(<MemoryRouter><BaseConocimiento /></MemoryRouter>);
    expect(await screen.findByText(/todavía no está activada/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Preguntar' })).toBeNull();
    unmount();

    estado.respuestas['GET /me/knowledge'] = { data: { enabled: true, documents: [{ id: 1, title: 'Redes', source: 'text', chars: 120, createdAt: '2026-12-09T10:00:00Z' }], usage: { documents: 1, chars: 120, limits: { documentos: 20, caracteresTotales: 300000 } } } };
    estado.respuestas['POST /me/knowledge/ask'] = { data: { status: 'completed', enough: true, answer: 'El DNS traduce nombres [S1].', sources: [{ id: 'S1', documentId: 1, title: 'Redes', excerpt: 'El protocolo DNS traduce' }] } };
    render(<MemoryRouter><BaseConocimiento /></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText('Tu pregunta'), { target: { value: '¿Qué hace el DNS?' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Preguntar' })); });
    expect(screen.getByText('El DNS traduce nombres [S1].')).toBeTruthy();
    expect(screen.getByText('[S1] Redes')).toBeTruthy();
  });
});
