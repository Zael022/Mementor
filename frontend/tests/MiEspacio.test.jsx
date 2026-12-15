import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Pomodoro from '../src/Componentes/Pomodoro.jsx';
import MiEspacio from '../src/Pages/MiEspacio.jsx';

// Fase 4b: temporizador de enfoque y espacio personal con la API simulada.
const { estado, responder } = vi.hoisted(() => {
  const estado = { respuestas: {}, llamadas: [] };
  const responder = (metodo) => (ruta, cuerpo) => {
    estado.llamadas.push({ metodo, ruta, cuerpo });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`] ?? estado.respuestas[`${metodo} *`];
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta ?? { data: [] });
  };
  return { estado, responder };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { id: 1, role: 'learner' } }) }));
vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn(() => Promise.resolve(true)) }));

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const ultima = (metodo) => estado.llamadas.filter((l) => l.metodo === metodo).at(-1);
const avanzar = async (ms) => { await act(async () => { vi.advanceTimersByTime(ms); }); };

describe('Pomodoro', () => {
  it('al completar el bloque guarda el tiempo entero y empieza el descanso', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
    estado.respuestas['POST /me/focus/sessions'] = { data: { id: 4, plannedMinutes: 15, label: 'Repaso', startedAt: new Date().toISOString() } };
    estado.respuestas['POST /me/focus/sessions/4/finish'] = { data: { id: 4, focusMinutes: 15, completed: true } };
    const alCambiar = vi.fn();
    render(<Pomodoro abierta={null} cursos={[]} alCambiar={alCambiar} />);
    fireEvent.change(screen.getByLabelText('Enfoque'), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('En qué vas a trabajar (opcional)'), { target: { value: 'Repaso' } });
    await act(async () => { fireEvent.submit(screen.getByRole('button', { name: 'Empezar enfoque' }).closest('form')); });
    expect(ultima('POST').cuerpo).toEqual({ plannedMinutes: 15, courseId: null, label: 'Repaso' });
    expect(screen.getByRole('timer').textContent).toBe('15:00');

    await avanzar(5 * 60000);
    expect(screen.getByRole('timer').textContent).toBe('10:00');
    await avanzar(10 * 60000 + 1000);
    // Deja resolver la petición de cierre (con temporizadores simulados no sirve waitFor).
    for (let i = 0; i < 5; i += 1) await act(async () => { await Promise.resolve(); });
    expect(ultima('POST').ruta).toBe('/me/focus/sessions/4/finish');
    expect(ultima('POST').cuerpo).toEqual({ focusSeconds: 900, completed: true });
    expect(screen.getByText('Descanso')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saltar descanso' })).toBeTruthy();
  });

  it('la pausa no cuenta y terminar antes guarda solo lo concentrado', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
    estado.respuestas['POST /me/focus/sessions'] = { data: { id: 5, plannedMinutes: 25, label: null, startedAt: new Date().toISOString() } };
    estado.respuestas['POST /me/focus/sessions/5/finish'] = { data: { id: 5, focusMinutes: 6, completed: false } };
    render(<Pomodoro abierta={null} cursos={[]} />);
    await act(async () => { fireEvent.submit(screen.getByRole('button', { name: 'Empezar enfoque' }).closest('form')); });
    await avanzar(4 * 60000);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    await avanzar(10 * 60000);
    expect(screen.getByRole('timer').textContent).toBe('21:00');
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar' }));
    await avanzar(2 * 60000);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Terminar ahora' })); });
    expect(ultima('POST').cuerpo).toEqual({ focusSeconds: 360, completed: false });
    expect(screen.getByRole('button', { name: 'Empezar enfoque' })).toBeTruthy();
  });

  it('retoma un bloque que quedó abierto', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const inicio = new Date(Date.now() - 5 * 60000).toISOString();
    render(<Pomodoro abierta={{ id: 9, plannedMinutes: 25, startedAt: inicio, label: 'Ensayo' }} cursos={[]} />);
    expect(screen.getByRole('timer').textContent).toBe('20:00');
    expect(screen.getByText('Ensayo')).toBeTruthy();
  });
});

describe('Mi espacio', () => {
  const ENFOQUE = { data: { enabled: true, open: null, today: { minutes: 35, completed: 1 }, week: { minutes: 120 }, recent: [] } };

  it('crea una meta y un apunte, y muestra el avance', async () => {
    estado.respuestas['GET /me/focus'] = ENFOQUE;
    estado.respuestas['GET /me/space/courses'] = { data: [{ id: 3, title: 'Fracciones' }] };
    estado.respuestas['GET /me/goals'] = { data: [{ id: 1, title: 'Una hora a la semana', metric: 'focus_minutes', period: 'week', target: 60, progress: 35, status: 'active', course: null }] };
    estado.respuestas['GET /me/notes'] = { data: [] };
    estado.respuestas['POST *'] = { data: {} };
    render(<MemoryRouter><MiEspacio /></MemoryRouter>);
    expect(await screen.findByText('Una hora a la semana')).toBeTruthy();
    expect(screen.getByText(/35 min · 1 bloque completo/)).toBeTruthy();
    expect(screen.getAllByText(/35 de 60 min/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Nueva meta' }));
    fireEvent.change(screen.getByLabelText('Meta'), { target: { value: 'Leer dos libros' } });
    fireEvent.change(screen.getByLabelText('Qué se mide'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('Objetivo'), { target: { value: '2' } });
    expect(screen.queryByLabelText('Periodo')).toBeNull();
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar meta' }).closest('form'));
    await waitFor(() => expect(estado.llamadas.find((l) => l.ruta === '/me/goals' && l.metodo === 'POST')?.cuerpo)
      .toEqual({ title: 'Leer dos libros', metric: 'custom', period: 'total', target: 2, courseId: null }));

    fireEvent.change(screen.getByLabelText('Título del apunte'), { target: { value: 'Dudas' } });
    fireEvent.change(screen.getByLabelText('Curso'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Texto'), { target: { value: '¿Cómo se simplifica?' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar apunte' }).closest('form'));
    await waitFor(() => expect(estado.llamadas.find((l) => l.ruta === '/me/notes' && l.metodo === 'POST')?.cuerpo)
      .toEqual({ title: 'Dudas', body: '¿Cómo se simplifica?', courseId: 3 }));
    expect(screen.getByRole('link', { name: 'Catálogo de cursos' })).toBeTruthy();
  });

  it('sin la flag, oculta el temporizador pero deja metas y apuntes', async () => {
    estado.respuestas['GET /me/focus'] = { data: { enabled: false } };
    estado.respuestas['GET *'] = { data: [] };
    render(<MemoryRouter><MiEspacio /></MemoryRouter>);
    expect(await screen.findByText('Temporizador no disponible')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Temporizador de enfoque' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Metas' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Apuntes' })).toBeTruthy();
  });
});
