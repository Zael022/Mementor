import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PanelActividad from '../src/Componentes/PanelActividad.jsx';
import { useLatidoActividad } from '../src/hooks/useLatidoActividad.js';
import MiActividad from '../src/Pages/MiActividad.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn() } }));
const sesion = { usuario: { role: 'student' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));

let visibilidad = 'visible';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilidad });

const DATOS = {
  hasData: true,
  period: { from: '2026-11-26', to: '2026-12-02' },
  activeTime: { weekMinutes: 42, previousWeekMinutes: 30, byDay: Array.from({ length: 14 }, (_, i) => ({ day: `2026-11-${String(19 + i).padStart(2, '0')}`, minutes: i })) },
  practice: { week: { intentos: 4, respondidas: 12, aciertos: 9, reintentos: 1 }, previousWeek: { intentos: 2 }, improvement: [{ title: 'Quiz de fracciones', attempts: 2, firstPct: 50, lastPct: 80 }] },
  lessons: { openedWeek: 2, completedWeek: 1, completedTotal: 3, timeByLesson: [] },
  consistency: { activeDaysWeek: 3, activeDaysPreviousWeek: 2, currentStreak: 2, bestStreak: 5 },
  tutor: { questionsWeek: 1, questionsPreviousWeek: 0 },
  assignments: { onTime: 2, late: 0, missing: 0 },
  alerts: [],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  visibilidad = 'visible';
  sesion.usuario = { role: 'student' };
  api.post.mockResolvedValue({ data: { counted: 60 } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Latidos de tiempo activo', () => {
  it('cuenta con la pestaña visible e interacción reciente y envía un latido por minuto', () => {
    renderHook(() => useLatidoActividad(3, 9));
    fireEvent.pointerDown(document.body);
    act(() => { vi.advanceTimersByTime(60000); });
    expect(api.post).toHaveBeenCalledTimes(1);
    const [ruta, cuerpo] = api.post.mock.calls[0];
    expect(ruta).toBe('/activity/heartbeat');
    expect(cuerpo).toMatchObject({ courseId: 3, lessonId: 9, seconds: 60 });
    expect(cuerpo.beatId).toMatch(/^[A-Za-z0-9-]{8,40}$/);
  });

  it('se detiene con la pestaña oculta', () => {
    renderHook(() => useLatidoActividad(3));
    visibilidad = 'hidden';
    act(() => { vi.advanceTimersByTime(5 * 60000); });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('se detiene tras 2 minutos sin interacción, y tocar a la mascota no cuenta', () => {
    renderHook(() => useLatidoActividad(3));
    act(() => { vi.advanceTimersByTime(60000); }); // primer minuto (interacción inicial al abrir)
    expect(api.post).toHaveBeenCalledTimes(1);
    const mascota = document.createElement('div');
    mascota.setAttribute('data-mascota', '');
    document.body.appendChild(mascota);
    act(() => { vi.advanceTimersByTime(60000); });
    fireEvent.pointerDown(mascota);
    act(() => { vi.advanceTimersByTime(5 * 60000); });
    // Solo cuenta hasta los 2 minutos desde la última interacción real.
    const total = api.post.mock.calls.reduce((suma, [, cuerpo]) => suma + cuerpo.seconds, 0);
    expect(total).toBeLessThanOrEqual(120);
  });

  it('un docente no envía latidos', () => {
    sesion.usuario = { role: 'teacher' };
    renderHook(() => useLatidoActividad(3));
    act(() => { vi.advanceTimersByTime(3 * 60000); });
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('Indicadores', () => {
  it('estado vacío claro', () => {
    render(<PanelActividad datos={{ hasData: false }} />);
    expect(screen.getByText('Aún no hay suficiente actividad para mostrar tendencias.')).toBeTruthy();
  });

  it('lenguaje descriptivo, recordatorio y tabla alternativa del gráfico', () => {
    render(<PanelActividad datos={DATOS} />);
    expect(screen.getByText(/Practicó 3 días/)).toBeTruthy();
    expect(screen.getByText(/no miden el aprendizaje por sí solos/)).toBeTruthy();
    expect(screen.getByText('12 min más que la semana anterior (30)')).toBeTruthy();
    expect(screen.getByRole('figure', { name: /Minutos activos por día/ })).toBeTruthy();
    expect(screen.getAllByRole('row').length).toBeGreaterThanOrEqual(15);
  });

  it('«Mi actividad» explica qué se mide y muestra los mismos datos del docente', async () => {
    vi.useRealTimers();
    api.get.mockImplementation(async (ruta) => (ruta.startsWith('/courses?') ? { data: [{ id: 3, title: 'Matemática' }] } : { data: DATOS }));
    render(<MemoryRouter><MiActividad /></MemoryRouter>);
    expect(await screen.findByText(/Practicó 3 días/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Qué se mide y para qué' })).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/courses/3/activity/me', expect.anything());
  });
});
