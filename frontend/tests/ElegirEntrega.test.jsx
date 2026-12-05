import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ElegirEntrega from '../src/Componentes/ElegirEntrega.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn() },
}));

// jsdom no implementa showModal: basta con marcar el diálogo como abierto.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
});
afterEach(cleanup);

const TRABAJO = {
  student: { id: 7, displayName: 'Ana Rojas' },
  assignments: [
    { submissionId: 31, assignmentId: 3, title: 'Medir ángulos', maxPoints: 100, submittedAt: '2026-12-04T15:00:00Z', gradePoints: null },
    { submissionId: 30, assignmentId: 2, title: 'Fracciones', maxPoints: 10, submittedAt: '2026-12-01T15:00:00Z', gradePoints: 9 },
  ],
  assessments: [{ attemptId: 5, assessmentId: 1, title: 'Examen 1', submittedAt: '2026-12-02T15:00:00Z', scorePct: 80 }],
  quizzes: [{ playId: 9, quizId: 2, title: 'Quiz rápido', finishedAt: '2026-12-03T15:00:00Z', correctCount: 4, totalQuestions: 5 }],
};

describe('ElegirEntrega', () => {
  it('lista estudiantes, muestra su trabajo y solo las tareas se pueden mandar a la IA', async () => {
    api.get.mockImplementation(async (ruta) => {
      if (ruta === '/courses/1/enrollments') return { data: [{ id: 1, status: 'active', student: { id: 7, displayName: 'Ana Rojas' } }, { id: 2, status: 'withdrawn', student: { id: 8, displayName: 'Retirado' } }] };
      if (ruta === '/courses/1/students/7/work') return { data: TRABAJO };
      return { data: [] };
    });
    const alElegir = vi.fn();
    render(<ElegirEntrega cursos={[{ id: 1, title: 'Matemática' }]} porRevisar={[{ submissionId: 31, studentId: 7, courseId: 1 }]} alElegir={alElegir} alCerrar={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Elegir estudiante y entrega' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Ana Rojas/ }));
    expect(screen.queryByText('Retirado')).toBeNull();
    expect(await screen.findByText('Examen 1')).toBeTruthy();
    expect(screen.getByText('80 %')).toBeTruthy();
    expect(screen.getByText('4 de 5 correctas')).toBeTruthy();
    // Dos tareas con su botón; exámenes y quizzes sin botón para la IA.
    const botones = screen.getAllByRole('button', { name: /^Usar con la IA/ });
    expect(botones).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Usar con la IA: Fracciones' }));
    expect(alElegir).toHaveBeenCalledWith({ submissionId: 30, texto: 'Fracciones · Ana Rojas' });
  });
});
