import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AvisoDiagnostico from '../src/Componentes/AvisoDiagnostico.jsx';
import CursoDiagnostico from '../src/Pages/CursoDiagnostico.jsx';
import DiagnosticoCurso from '../src/Pages/DiagnosticoCurso.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
const sesion = { usuario: { role: 'learner' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));

const PREGUNTA = { id: 5, moduleId: 1, stem: '¿Qué indica el denominador?', options: [{ id: 51, body: 'Partes iguales' }, { id: 52, body: 'Partes tomadas' }] };
const PLAN = { steps: ['Empieza en «Operaciones».', 'Dedica 4 h por semana, con un ritmo constante (3 días de estudio).'], estimatedWeeks: 2, studyPlan: { minutesPerSession: 80, studyDays: [1, 3, 5] } };
const enRuta = (elemento, ruta = '/aprendiz/cursos/3/diagnostico') => render(
  <MemoryRouter initialEntries={[ruta]}><Routes><Route path="/aprendiz/cursos/:id/diagnostico" element={elemento} /><Route path="/docente/cursos/:id/diagnostico" element={elemento} /><Route path="/aprendiz/cursos/:id" element={elemento} /></Routes></MemoryRouter>,
);

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = { role: 'learner' }; });
afterEach(cleanup);

describe('Diagnóstico de quien cursa', () => {
  it('responde y ve su plan sugerido', async () => {
    let respondido = false;
    api.get.mockImplementation(() => Promise.resolve({ data: { enabled: true, intro: null, questions: [PREGUNTA], formats: ['text', 'video', 'examples', 'summary', 'audio'], mine: respondido ? { skipped: false, plan: PLAN, formats: ['examples'] } : null } }));
    api.post.mockImplementation(() => { respondido = true; return Promise.resolve({ data: {} }); });
    enRuta(<DiagnosticoCurso />);
    fireEvent.click(await screen.findByRole('button', { name: 'Empezar' }));
    fireEvent.click(screen.getByLabelText('Partes iguales'));
    fireEvent.change(screen.getByLabelText('Horas por semana que puedes dedicar'), { target: { value: '4' } });
    fireEvent.click(screen.getByLabelText('Ejemplos'));
    fireEvent.click(screen.getByRole('button', { name: 'Ver mi plan sugerido' }));
    expect(await screen.findByText('Empieza en «Operaciones».')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/courses/3/diagnostic', expect.objectContaining({ answers: [{ questionId: 5, optionId: 51 }], hoursPerWeek: 4, formats: ['examples'], pace: 'steady' }));
    // El aprendiz no tiene el plan de estudio del alumnado institucional.
    expect(screen.queryByRole('button', { name: 'Crear mi plan de estudio con esto' })).toBeNull();
  });

  it('el aviso se puede saltar y no aparece si está desactivado', async () => {
    api.get.mockResolvedValue({ data: { enabled: true, intro: 'Hola', questions: [], formats: [], mine: null } });
    api.post.mockResolvedValue({ data: { skipped: true } });
    enRuta(<AvisoDiagnostico cursoId={3} base="/aprendiz" />, '/aprendiz/cursos/3');
    expect(await screen.findByText(/No afecta tu nota/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(api.post).toHaveBeenCalledWith('/courses/3/diagnostic/skip');
    cleanup();
    api.get.mockResolvedValue({ data: { enabled: false, questions: [], formats: [], mine: null } });
    const { container } = enRuta(<AvisoDiagnostico cursoId={3} base="/aprendiz" />, '/aprendiz/cursos/3');
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(container.textContent).toBe('');
  });
});

describe('Diagnóstico del docente', () => {
  it('agrega una pregunta con su opción correcta', async () => {
    sesion.usuario = { role: 'teacher' };
    api.get.mockImplementation((ruta) => Promise.resolve({
      '/courses/3': { data: { id: 3, title: 'Fracciones', code: 'F-1', teachers: [], modules: [] } },
      '/courses/3/diagnostic/config': { data: { enabled: true, intro: null, questions: [], modules: [{ id: 1, title: 'Base' }], bank: [] } },
      '/courses/3/diagnostic/results': { data: { total: 0, skipped: 0, modules: [], formats: {}, pace: {}, averageHours: null, accessibilityRequests: 0, people: [] } },
    }[ruta]));
    api.post.mockResolvedValue({ data: { id: 9 } });
    enRuta(<CursoDiagnostico />, '/docente/cursos/3/diagnostico');
    fireEvent.change(await screen.findByLabelText('Nueva pregunta'), { target: { value: '¿Qué es un numerador?' } });
    fireEvent.change(screen.getByLabelText('Módulo que mide la pregunta'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Opción 1'), { target: { value: 'Las partes tomadas' } });
    fireEvent.change(screen.getByLabelText('Opción 2'), { target: { value: 'El total' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar pregunta' }));
    expect(await screen.findByText('Pregunta agregada.')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/courses/3/diagnostic/questions', { stem: '¿Qué es un numerador?', moduleId: 1, options: [{ body: 'Las partes tomadas', isCorrect: true }, { body: 'El total', isCorrect: false }] });
    expect(screen.getByText('Todavía nadie respondió.')).toBeTruthy();
  });
});
