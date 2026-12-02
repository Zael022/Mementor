import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MiAsistencia from '../src/Componentes/MiAsistencia.jsx';
import CursoAsistencia from '../src/Pages/CursoAsistencia.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({
  ...await importOriginal(),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), upload: vi.fn() },
}));
const sesion = { usuario: { role: 'teacher', displayName: 'Doc' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));

const CURSO = { id: 3, code: 'MAT', title: 'Matemática', status: 'published', modules: [] };
const LISTA = {
  classDate: '2026-12-01', rollKey: 's:9', session: { id: 9, title: 'Clase del martes', startsAt: '2026-12-01T15:00:00Z' }, takenAt: null, updatedAt: null, toleranceMinutes: 10,
  students: [
    { id: 1, displayName: 'Ana', suggestion: { status: 'present' }, record: null },
    { id: 2, displayName: 'Beto', suggestion: { status: 'late', lateMinutes: 25 }, record: null },
    { id: 3, displayName: 'Carla', suggestion: { status: 'absent' }, record: null },
  ],
};
const REGISTRO = (extra) => ({
  id: 50, classDate: '2026-12-01', session: { id: 9, title: 'Clase del martes' }, studentId: 1, studentName: 'Ana', status: 'absent', lateMinutes: null, note: null,
  effectiveStatus: 'absent', recordedAt: '2026-12-01T16:00:00Z', updatedAt: '2026-12-01T16:00:00Z', justificationDeadline: '2026-12-08', canJustify: true, justifications: [], ...extra,
});

function pintarDocente(ruta = '/docente/cursos/3/asistencia') {
  return render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path="/docente/cursos/:id/asistencia" element={<CursoAsistencia />} /></Routes></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  sesion.usuario = { role: 'teacher', displayName: 'Doc' };
  api.get.mockImplementation(async (ruta) => {
    if (ruta === '/courses/3') return { data: CURSO };
    if (ruta === '/courses/3/sessions') return { data: [{ id: 9, title: 'Clase del martes', startsAt: '2026-12-01T15:00:00Z', state: 'ended' }] };
    if (ruta.startsWith('/courses/3/attendance/roll')) return { data: LISTA };
    if (ruta.startsWith('/courses/3/justifications')) return { data: [] };
    if (ruta.startsWith('/courses/3/attendance')) return { data: { students: [], records: [], justificationDays: 5 } };
    return { data: [] };
  });
});
afterEach(cleanup);

describe('Pase de lista', () => {
  it('trae la sugerencia, «Marcar todos presentes» y las letras P, T y A cambian el estado', async () => {
    pintarDocente();
    const beto = await screen.findByRole('radiogroup', { name: 'Asistencia de Beto' });
    await waitFor(() => expect(within(beto).getByRole('radio', { name: 'Tardía' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText(/revísala antes de guardar/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar todos presentes' }));
    expect(within(beto).getByRole('radio', { name: 'Asistencia' }).getAttribute('aria-checked')).toBe('true');
    const filaCarla = screen.getByRole('radiogroup', { name: 'Asistencia de Carla' }).closest('li');
    fireEvent.keyDown(filaCarla, { key: 'a' });
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Asistencia de Beto' }).closest('li'), { key: 't' });
    fireEvent.change(screen.getAllByLabelText('Minutos de atraso')[0], { target: { value: '12' } });
    // Flecha abajo mueve el foco a la siguiente persona.
    const filaAna = screen.getByRole('radiogroup', { name: 'Asistencia de Ana' }).closest('li');
    filaAna.focus();
    fireEvent.keyDown(filaAna, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('radiogroup', { name: 'Asistencia de Beto' }).closest('li'));
    api.put.mockResolvedValue({ data: LISTA });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar lista' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [ruta, cuerpo] = api.put.mock.calls[0];
    expect(ruta).toBe('/courses/3/attendance/roll');
    expect(cuerpo.sessionId).toBe(9);
    expect(cuerpo.entries).toEqual([
      { studentId: 1, status: 'present' }, { studentId: 2, status: 'late', lateMinutes: 12 }, { studentId: 3, status: 'absent' },
    ]);
  });

  it('la bandeja exige motivo para rechazar y muestra el comprobante dentro de MENTOR', async () => {
    api.get.mockImplementation(async (ruta) => {
      if (ruta === '/courses/3') return { data: CURSO };
      if (ruta === '/courses/3/sessions') return { data: [] };
      if (ruta.startsWith('/courses/3/justifications')) {
        return { data: [{ id: 7, studentId: 1, studentName: 'Ana', reason: 'Cita médica', status: 'pending', submittedAt: '2026-12-02T10:00:00Z', fileName: 'cita.png', hasFile: true, record: { id: 50, classDate: '2026-12-01', status: 'absent' } }] };
      }
      return { data: [] };
    });
    pintarDocente('/docente/cursos/3/asistencia?ver=justificaciones');
    await screen.findByText(/Cita médica/);
    const rechazar = screen.getByRole('button', { name: 'Rechazar' });
    expect(rechazar.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ver comprobante aquí' }));
    expect(screen.getByRole('img', { name: 'Comprobante de Ana' }).getAttribute('src')).toBe('/api/v1/justifications/7/proof');
    fireEvent.change(screen.getByLabelText(/Motivo del rechazo/), { target: { value: 'La fecha no coincide.' } });
    api.post.mockResolvedValue({ data: {} });
    fireEvent.click(rechazar);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/justifications/7/review', { decision: 'reject', reason: 'La fecha no coincide.' }));
  });

  it('sin clases con lista muestra un estado vacío en el resumen', async () => {
    pintarDocente('/docente/cursos/3/asistencia?ver=resumen');
    expect(await screen.findByText(/Todavía no hay clases con lista pasada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Descargar CSV' }).getAttribute('href')).toBe('/api/v1/courses/3/attendance.csv');
  });
});

describe('Mi asistencia', () => {
  it('muestra fechas y estados, y justifica con comprobante', async () => {
    api.get.mockResolvedValue({ data: { records: [REGISTRO(), REGISTRO({ id: 51, status: 'late', lateMinutes: 10, effectiveStatus: 'absent', canJustify: false, justifications: [{ id: 3, status: 'rejected', rejectionReason: 'No es legible.', submittedAt: '2026-12-01T18:00:00Z', reviewedAt: '2026-12-02T09:00:00Z', reviewer: 'Doc', hasFile: true }] })], summary: { classes: 2, present: 0, late: 0, absent: 2, justified: 0, inReview: 0, rejected: 1, attendancePct: 0 } } });
    render(<MemoryRouter><MiAsistencia cursoId={3} /></MemoryRouter>);
    expect(await screen.findByText('Motivo: No es legible.')).toBeTruthy();
    expect(screen.getByText(/Revisada: .* por Doc/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Justificar' }));
    const formulario = screen.getByRole('form', { name: /Justificar la clase/ });
    fireEvent.change(within(formulario).getByLabelText('Motivo'), { target: { value: 'Estuve enferma.' } });
    const archivo = new File(['%PDF-1.4'], 'dictamen.pdf', { type: 'application/pdf' });
    fireEvent.change(within(formulario).getByLabelText(/Comprobante/), { target: { files: [archivo] } });
    api.upload.mockResolvedValue({ data: { id: 9, status: 'pending' } });
    // jsdom no ve el archivo elegido como válido para «required»: se envía el formulario directamente.
    fireEvent.submit(formulario);
    await waitFor(() => expect(api.upload).toHaveBeenCalled());
    const [ruta, datos] = api.upload.mock.calls[0];
    expect(ruta).toBe('/attendance/50/justifications');
    expect(datos.get('reason')).toBe('Estuve enferma.');
    expect(datos.get('file').name).toBe('dictamen.pdf');
    expect(await screen.findByText(/Justificación enviada/)).toBeTruthy();
  });

  it('sin registros lo dice claramente', async () => {
    api.get.mockResolvedValue({ data: { records: [], summary: { classes: 0 } } });
    render(<MemoryRouter><MiAsistencia cursoId={3} /></MemoryRouter>);
    expect(await screen.findByText(/Todavía no hay clases con lista pasada/)).toBeTruthy();
  });
});
