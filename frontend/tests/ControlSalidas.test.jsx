import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EstudianteEvaluacion from '../src/Pages/EstudianteEvaluacion.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { role: 'student' } }) }));

const REGLAS = {
  mode: 'penalize_finish', toleranceSeconds: 3, fullscreen: true, penaltyCapPct: 50, limit: 4,
  steps: ['1.ª salida: solo una advertencia.', '2.ª salida: se descuenta el 5 % de tu nota.', '3.ª salida: se descuenta el 10 % de tu nota.', '4.ª salida: el examen se finaliza y se entrega con lo que respondiste.'],
  summary: ['Cuenta como salida cambiar de pestaña o de ventana durante 3 segundos o más.', 'Perder la conexión a internet no cuenta como salida.'],
};
const EVALUACION = {
  id: 5, courseId: 2, title: 'Examen de fracciones', passingScore: 60, maxAttempts: 2, attemptsUsed: 0, inProgressAttemptId: null, status: 'published', exitControl: REGLAS,
  questions: [{ id: 11, stem: '¿1/2 + 1/2?', points: 1, options: [{ id: 21, body: '1' }, { id: 22, body: '2' }] }],
};

let visible = 'visible';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visible });

function montar(datos = EVALUACION) {
  api.get.mockImplementation((ruta) => Promise.resolve({ data: ruta.startsWith('/attempts/') ? { status: 'in_progress', draftAnswers: [{ questionId: 11, selectedOptionId: 21 }], exitsCounted: 0, limit: 4 } : datos }));
  return render(<MemoryRouter initialEntries={['/estudiante/evaluaciones/5']}><Routes><Route path="/estudiante/evaluaciones/:id" element={<EstudianteEvaluacion />} /></Routes></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  visible = 'visible';
  api.post.mockImplementation((ruta) => {
    if (ruta.endsWith('/attempts')) return Promise.resolve({ data: { attemptId: 9 } });
    if (ruta.endsWith('/exits')) return Promise.resolve({ data: { counted: true, consequence: 'warning', message: 'Advertencia: saliste de la pestaña del examen.', exitsCounted: 1, limit: 4, penaltyPct: 0, status: 'in_progress' } });
    return Promise.resolve({ data: { exitsCounted: 0, limit: 4, penaltyPct: 0, status: 'in_progress' } });
  });
  api.put.mockResolvedValue({ data: { saved: true } });
});
afterEach(() => { cleanup(); delete document.documentElement.dataset.examen; });

describe('Control de salida de pestaña', () => {
  it('muestra las reglas y exige aceptarlas antes de comenzar', async () => {
    montar();
    expect(await screen.findByText(/se descuenta el 5 %/)).toBeTruthy();
    const comenzar = screen.getByRole('button', { name: 'Comenzar intento' });
    expect(comenzar.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Leí y acepto las reglas de este examen'));
    expect(comenzar.disabled).toBe(false);
    fireEvent.click(comenzar);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/assessments/5/attempts', { acceptExitRules: true }));
    // Retoma las respuestas guardadas y muestra el indicador.
    expect(await screen.findByText('Salidas: 0 de 4')).toBeTruthy();
    expect(screen.getByLabelText('1').checked).toBe(true);
    expect(document.documentElement.dataset.examen).toBe('activo');
  });

  it('al volver a la pestaña informa la salida y muestra un diálogo accesible con el foco', async () => {
    montar();
    fireEvent.click(await screen.findByLabelText('Leí y acepto las reglas de este examen'));
    fireEvent.click(screen.getByRole('button', { name: 'Comenzar intento' }));
    await screen.findByText('Salidas: 0 de 4');
    act(() => { visible = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { visible = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
    const dialogo = await screen.findByRole('alertdialog', { name: 'Advertencia' });
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    await waitFor(() => expect(document.activeElement?.id).toBe('titulo-dialogo-salida'));
    const llamada = api.post.mock.calls.find(([ruta]) => ruta.endsWith('/exits'));
    expect(llamada[1]).toMatchObject({ kind: 'hidden', answers: [{ questionId: 11, selectedOptionId: 21 }] });
    expect(screen.getByText('Salidas: 1 de 4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Entendido, seguir con el examen' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('sin control activo no hay reglas ni indicador', async () => {
    montar({ ...EVALUACION, exitControl: { mode: 'off' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Comenzar intento' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/assessments/5/attempts', {}));
    expect(screen.queryByText(/Salidas:/)).toBeNull();
  });
});
