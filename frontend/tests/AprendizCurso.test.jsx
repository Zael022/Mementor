import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AprendizCurso from '../src/Pages/AprendizCurso.jsx';
import Foros from '../src/Pages/Foros.jsx';
import { api } from '../src/services/api.js';
import { baseAlumno } from '../src/utils/cursos.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { role: 'learner' } }) }));

const CURSO = {
  id: 3, title: 'Fracciones abiertas', teachers: [{ id: 1, displayName: 'Docente Uno' }],
  modules: [{ id: 1, title: 'Fracciones', topics: [{ id: 2, title: 'Qué es', lessons: [{ id: 9, title: 'Partes', completed: true }] }] }],
};
const RESPUESTAS = {
  '/courses/3': { data: CURSO },
  '/courses/3/assignments': { data: [{ id: 5, title: 'Ejercicios', dueAt: null, submitted: true, gradePoints: null, maxPoints: 10 }] },
  '/courses/3/assessments': { data: [{ id: 6, title: 'Cuestionario', questionCount: 2, attemptsUsed: 0, maxAttempts: 1, bestScorePct: null, status: 'published', lastAttemptId: null }] },
  '/courses/3/sessions': { data: [] },
  '/courses/3/readings': { data: [] },
  '/courses/3/materials': { data: [] },
  '/forums/rooms': { data: { audience: 'learners', rooms: [{ slug: 'catalogo-4', title: 'Sala del catálogo · Colegio Central', scope: 'institution', courseId: null }] } },
  '/forums/status': { data: { rulesAccepted: true, notices: [] } },
};

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation((ruta) => Promise.resolve(RESPUESTAS[ruta.split('?')[0]] ?? { data: { total: 0, topics: [], room: {} } }));
});
afterEach(cleanup);

describe('Prefijo de quien cursa', () => {
  it('aprendiz y estudiante', () => {
    expect(baseAlumno('learner')).toBe('/aprendiz');
    expect(baseAlumno('student')).toBe('/estudiante');
  });
});

describe('Curso del aprendiz', () => {
  it('muestra sus herramientas con rutas de /aprendiz', async () => {
    render(<MemoryRouter initialEntries={['/aprendiz/cursos/3']}><Routes><Route path="/aprendiz/cursos/:id" element={<AprendizCurso />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Fracciones abiertas' })).toBeTruthy();
    expect(screen.getByText('1 de 1 lecciones completadas')).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'Ejercicios' })).getAttribute('href')).toBe('/aprendiz/tareas/5');
    expect(screen.getByText(/Entregada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Resolver' }).getAttribute('href')).toBe('/aprendiz/evaluaciones/6');
    expect(screen.getByRole('link', { name: 'Preguntar al tutor IA' }).getAttribute('href')).toBe('/aprendiz/tutor/3');
    expect(screen.getByRole('link', { name: 'Sala del curso' }).getAttribute('href')).toBe('/foros/curso-3');
  });
});

describe('Sala del catálogo', () => {
  it('el aprendiz entra a su primera sala, no a la de la institución', async () => {
    render(<MemoryRouter initialEntries={['/foros']}><Routes><Route path="/foros" element={<Foros />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Sala del catálogo' })).toBeTruthy();
    // Los temas se piden justo después de elegir la sala: se espera a esa llamada.
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/forums/rooms/catalogo-4/topics'), expect.anything()));
    expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/forums/rooms/institucion'), expect.anything());
  });
});
