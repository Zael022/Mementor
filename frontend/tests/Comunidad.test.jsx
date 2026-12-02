import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Retroalimentacion from '../src/Componentes/Retroalimentacion.jsx';
import AlertasSeguridad from '../src/Pages/AlertasSeguridad.jsx';
import CursoRetroalimentacion from '../src/Pages/CursoRetroalimentacion.jsx';
import Foros from '../src/Pages/Foros.jsx';
import { api } from '../src/services/api.js';
import { aMinuto, aSegundos } from '../src/utils/comunidad.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
const sesion = { usuario: { role: 'student' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));
vi.mock('../src/Componentes/BuscadorCurso.jsx', () => ({ default: () => null }));

// Responde según la ruta pedida.
function rutas(mapa) {
  api.get.mockImplementation((ruta) => {
    const clave = Object.keys(mapa).find((inicio) => ruta.startsWith(inicio));
    return clave ? Promise.resolve({ data: typeof mapa[clave] === 'function' ? mapa[clave](ruta) : mapa[clave] }) : Promise.reject(new Error(`sin datos: ${ruta}`));
  });
}

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = { role: 'student' }; });
afterEach(cleanup);

describe('Retroalimentación de clases', () => {
  it('convierte minutos del video', () => {
    expect(aSegundos('12:30')).toBe(750);
    expect(aSegundos('1:02:03')).toBe(3723);
    expect(aSegundos('12:75')).toBeNull();
    expect(aMinuto(750)).toBe('12:30');
  });

  it('en una lección con video envía el minuto exacto y avisa que es anónima', async () => {
    rutas({ '/courses/4/feedback/mine': { feedback: null, canGive: true, recorded: true, title: 'Video' } });
    api.post.mockResolvedValue({ data: { feedback: { id: 1 }, support: null } });
    render(<Retroalimentacion cursoId={4} lessonId={9} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Dar retroalimentación' }));
    fireEvent.click(screen.getByLabelText('No entendí una parte'));
    fireEvent.click(screen.getByLabelText('4'));
    fireEvent.change(screen.getByLabelText('Minuto del video (opcional)'), { target: { value: '12:30' } });
    expect(screen.getByText(/sin tu nombre/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][0]).toBe('/courses/4/feedback');
    expect(api.post.mock.calls[0][1]).toMatchObject({ lessonId: 9, rating: 4, categories: ['not_understood'], videoSecond: 750 });
  });

  it('no se muestra si la persona no puede opinar', async () => {
    rutas({ '/courses/4/feedback/mine': { feedback: null, canGive: false, recorded: false, title: 'Clase' } });
    render(<Retroalimentacion cursoId={4} sessionId={2} />);
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Dar retroalimentación' })).toBeNull();
  });

  it('panel del docente: con menos de 3 respuestas muestra comentarios sin estadísticas ni nombres', async () => {
    sesion.usuario = { role: 'teacher' };
    rutas({
      '/courses/4/feedback/detail': { title: 'Clase de fracciones', recorded: false, responses: 2, minimumForStats: 3, stats: null, comments: [{ id: 7, comment: 'No entendí el común denominador.', partText: null, videoSecond: null, categories: ['not_understood'] }] },
      '/courses/4/feedback': { classes: [{ sessionId: 2, lessonId: null, kind: 'session', title: 'Clase de fracciones', date: null, responses: 2 }] },
      '/courses/4': { id: 4, code: 'MAT', title: 'Matemática', status: 'published' },
    });
    render(<MemoryRouter initialEntries={['/docente/cursos/4/retroalimentacion']}><Routes><Route path="/docente/cursos/:id/retroalimentacion" element={<CursoRetroalimentacion />} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Clase de fracciones' }));
    expect(await screen.findByText('No entendí el común denominador.')).toBeTruthy();
    expect(screen.getByText(/no se muestran promedios/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Responder a la clase' }).getAttribute('href')).toContain('/anuncios?titulo=');
  });
});

describe('Foros', () => {
  it('pide aceptar las reglas antes de publicar y muestra el estado vacío', async () => {
    rutas({
      '/forums/rooms/': { total: 0, page: 1, pageSize: 20, topics: [], room: { slug: 'institucion' } },
      '/forums/rooms': { audience: 'students', rooms: [{ slug: 'institucion', title: 'Sala de estudiantes', scope: 'institution' }] },
      '/forums/status': { rulesAccepted: false, suspendedUntil: null, notices: [], moderator: false },
    });
    api.post.mockResolvedValue({ data: { rulesAccepted: true } });
    render(<MemoryRouter><Foros /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Sala de estudiantes' })).toBeTruthy();
    expect(await screen.findByText('Todavía no hay temas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nuevo tema' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Acepto las reglas' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/forums/rules/accept'));
  });
});

describe('Alertas de convivencia', () => {
  it('la bandeja no muestra contenido y abrir pide un motivo', async () => {
    sesion.usuario = { role: 'institution_admin' };
    rutas({
      '/institution/safety-alerts': { protocol: 'Avisar a orientación.', alerts: [{ id: 3, source: 'report', category: 'harassment', categoryName: 'Acoso o bullying', urgent: false, placeLabel: 'Sala de estudiantes · Institución', status: 'open', createdAt: '2026-12-01T10:00:00Z' }] },
      '/institution/forum-moderators': { moderators: [] },
    });
    api.post.mockResolvedValue({ data: { alert: { id: 3 }, reportReason: 'Me excluye.', content: { type: 'forum_post', topic: 'Grupo', before: [], after: [], flagged: { id: 9, body: 'Mensaje señalado de prueba', createdAt: '2026-12-01T10:00:00Z' } } } });
    render(<MemoryRouter><AlertasSeguridad /></MemoryRouter>);
    expect(await screen.findByText('Acoso o bullying')).toBeTruthy();
    expect(screen.queryByText('Mensaje señalado de prueba')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir alerta' }));
    const motivo = screen.getByLabelText('Motivo para abrirla');
    expect(motivo.required).toBe(true);
    fireEvent.change(motivo, { target: { value: 'Reporte de acoso en la sala.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(await screen.findByText('Mensaje señalado de prueba')).toBeTruthy();
    expect(api.post.mock.calls[0]).toEqual(['/institution/safety-alerts/3/open', { reason: 'Reporte de acoso en la sala.', revealIdentity: false }]);
  });

  it('la auditoría solo lee: sin botón para abrir', async () => {
    sesion.usuario = { role: 'auditor' };
    rutas({ '/institution/safety-alerts': { protocol: null, alerts: [{ id: 3, source: 'automatic', category: 'self_harm', categoryName: 'Riesgo de autolesión', urgent: true, placeLabel: 'Sala', status: 'open', createdAt: '2026-12-01T10:00:00Z' }] } });
    render(<MemoryRouter><AlertasSeguridad /></MemoryRouter>);
    expect(await screen.findByText('Riesgo de autolesión')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrir alerta' })).toBeNull();
    expect(screen.getByRole('alert').textContent).toMatch(/9-1-1/);
  });
});
