import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ApunteClase from '../src/Componentes/ApunteClase.jsx';
import Reuniones from '../src/Pages/Reuniones.jsx';
import SalaClase from '../src/Pages/SalaClase.jsx';

// Fase 6: apuntes privados por clase, historial de reuniones y sala de LiveKit (cliente simulado).
const { estado, responder, salas } = vi.hoisted(() => {
  const estado = { respuestas: {}, llamadas: [] };
  const responder = (metodo) => (ruta, cuerpo) => {
    estado.llamadas.push({ metodo, ruta, cuerpo });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`];
    if (respuesta instanceof Error) return Promise.reject(respuesta);
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta ?? { data: [] });
  };
  return { estado, responder, salas: [] };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { id: 1, role: 'student' }, preferencias: {} }) }));
vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn(() => Promise.resolve(true)) }));
vi.mock('livekit-client', () => {
  class Room {
    constructor() {
      this.oyentes = {};
      this.state = 'connected';
      this.canPlaybackAudio = true;
      this.activeSpeakers = [];
      this.remoteParticipants = new Map();
      this.localParticipant = {
        identity: 'u1', name: 'Ana', isMicrophoneEnabled: false, isCameraEnabled: false, isScreenShareEnabled: false,
        getTrackPublication: () => undefined,
        setMicrophoneEnabled: vi.fn(async (valor) => { this.localParticipant.isMicrophoneEnabled = valor; }),
        setCameraEnabled: vi.fn(async () => { const error = new Error('denied'); error.name = 'NotAllowedError'; throw error; }),
        setScreenShareEnabled: vi.fn(async () => {}),
      };
      this.connect = vi.fn(async () => {});
      this.disconnect = vi.fn(async () => {});
      salas.push(this);
    }
    on(evento, oyente) { (this.oyentes[evento] ||= []).push(oyente); return this; }
    off(evento, oyente) { this.oyentes[evento] = (this.oyentes[evento] || []).filter((actual) => actual !== oyente); return this; }
    emitir(evento, ...args) { (this.oyentes[evento] || []).forEach((oyente) => oyente(...args)); }
  }
  const nombres = ['ParticipantConnected', 'ParticipantDisconnected', 'TrackSubscribed', 'TrackUnsubscribed', 'TrackMuted', 'TrackUnmuted',
    'LocalTrackPublished', 'LocalTrackUnpublished', 'ActiveSpeakersChanged', 'ConnectionStateChanged', 'AudioPlaybackStatusChanged', 'Disconnected', 'DataReceived'];
  return {
    Room, RoomEvent: Object.fromEntries(nombres.map((nombre) => [nombre, nombre])),
    Track: { Source: { Camera: 'camera', Microphone: 'microphone', ScreenShare: 'screen_share' } },
    ConnectionState: { Reconnecting: 'reconnecting' },
  };
});

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; salas.length = 0; });
afterEach(cleanup);
const ultima = (metodo) => estado.llamadas.filter((llamada) => llamada.metodo === metodo).at(-1);
const conRuta = (ruta, patron, elemento) => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path={patron} element={elemento} /><Route path="*" element={<p>Otra página</p>} /></Routes></MemoryRouter>);

const pasada = { id: 5, courseId: 2, courseTitle: 'Matemática', title: 'Repaso', startsAt: '2026-12-01T15:00:00Z', durationMinutes: 60, status: 'scheduled', state: 'ended', modality: 'virtual', videoProvider: 'external', attended: true, hasNote: true, recordingUrl: 'https://videos.test/r' };

describe('Apunte de una clase', () => {
  it('guarda, avisa que es privado y permite borrarlo', async () => {
    estado.respuestas['GET /sessions/5/my-note'] = { data: null };
    estado.respuestas['PUT /sessions/5/my-note'] = { data: { id: 1, sessionId: 5, body: 'Idea clave', updatedAt: '2026-12-01T16:00:00Z' } };
    render(<ApunteClase sesionId={5} />);
    const campo = await screen.findByLabelText('Mis apuntes de la clase');
    expect(screen.getByText(/solo tú lo ves, ni el docente ni la administración/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar apunte' }).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '  Idea clave  ' } });
    estado.respuestas['GET /sessions/5/my-note'] = { data: { id: 1, sessionId: 5, body: 'Idea clave', updatedAt: '2026-12-01T16:00:00Z' } };
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar apunte' })); });
    expect(ultima('PUT').cuerpo).toEqual({ body: 'Idea clave' });
    estado.respuestas['DELETE /sessions/5/my-note'] = { data: null };
    const borrar = await screen.findByRole('button', { name: 'Borrar apunte' });
    estado.respuestas['GET /sessions/5/my-note'] = { data: null };
    await act(async () => { fireEvent.click(borrar); });
    expect(ultima('DELETE').ruta).toBe('/sessions/5/my-note');
  });
});

describe('Historial de reuniones', () => {
  it('filtra por momento, curso y apuntes, y muestra grabación y asistencia', async () => {
    estado.respuestas['GET /me/meetings?when=all'] = { data: { sessions: [pasada], courses: [{ id: 2, title: 'Matemática' }] } };
    estado.respuestas['GET /me/meetings?when=past'] = { data: { sessions: [pasada], courses: [{ id: 2, title: 'Matemática' }] } };
    estado.respuestas['GET /me/meetings?when=past&courseId=2&withNotes=true'] = { data: { sessions: [], courses: [{ id: 2, title: 'Matemática' }] } };
    conRuta('/reuniones', '/reuniones', <Reuniones />);
    expect(await screen.findByRole('heading', { name: /Repaso/ })).toBeTruthy();
    expect(screen.getByText('Asististe')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver grabación de Repaso' }).getAttribute('href')).toBe('https://videos.test/r');
    expect(screen.getByRole('button', { name: 'Ver mis apuntes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Pasadas' }));
    await screen.findByRole('heading', { name: /Repaso/ });
    fireEvent.change(screen.getByLabelText('Curso'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Solo las que tienen mis apuntes' }));
    expect(await screen.findByText('No hay reuniones con estos filtros')).toBeTruthy();
    expect(ultima('GET').ruta).toBe('/me/meetings?when=past&courseId=2&withNotes=true');
  });

  it('una clase abierta con sala de MENTOR lleva a la sala, sin abrir otra pestaña', async () => {
    const abrir = vi.spyOn(window, 'open');
    const ahora = Date.now();
    const enVivo = { ...pasada, id: 9, title: 'En vivo', startsAt: new Date(ahora - 5 * 60000).toISOString(), state: 'live', videoProvider: 'livekit', hasNote: false, recordingUrl: null, attended: false };
    estado.respuestas['GET /me/meetings?when=all'] = { data: { sessions: [enVivo], courses: [{ id: 2, title: 'Matemática' }] } };
    conRuta('/reuniones', '/reuniones', <Reuniones />);
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar a la sala' }));
    expect(await screen.findByText('Otra página')).toBeTruthy();
    expect(abrir).not.toHaveBeenCalled();
    abrir.mockRestore();
  });
});

const ENTRADA = { provider: 'livekit', serverUrl: 'wss://sala.livekit.test', token: 'token-firmado', roomName: 'mentor-clase-9', moderator: false,
  session: { id: 9, courseId: 2, title: 'Clase de fracciones', startsAt: '2026-12-10T15:00:00Z', durationMinutes: 50 } };

describe('Sala de video de MENTOR', () => {
  it('entra con todo apagado salvo lo elegido, alterna el micrófono y explica un permiso negado', async () => {
    estado.respuestas['GET /sessions/9/my-note'] = { data: null };
    estado.respuestas['POST /sessions/9/join'] = { data: ENTRADA };
    conRuta('/clases/9/sala', '/clases/:id/sala', <SalaClase />);
    expect(screen.getByText(/Nada se graba/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Entrar con el micrófono encendido' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Entrar a la sala' })); });
    const sala = salas[0];
    expect(sala.connect).toHaveBeenCalledWith('wss://sala.livekit.test', 'token-firmado');
    expect(sala.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(true);
    expect(sala.localParticipant.setCameraEnabled).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { level: 1, name: 'Clase de fracciones' })).toBeTruthy();
    expect(screen.getByText('1 persona en la sala.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Micrófono' }).getAttribute('aria-pressed')).toBe('true');

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cámara' })); });
    expect(screen.getByRole('alert').textContent).toMatch(/no dio permiso para usar la cámara/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Micrófono' })); });
    expect(screen.getByRole('button', { name: 'Micrófono' }).getAttribute('aria-pressed')).toBe('false');

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salir de la sala' })); });
    expect(sala.disconnect).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Entrar a la sala' })).toBeTruthy();
  });

  it('si el servidor no tiene la sala configurada, muestra su error y no conecta', async () => {
    estado.respuestas['GET /sessions/9/my-note'] = { data: null };
    estado.respuestas['POST /sessions/9/join'] = new Error('La sala de video no está configurada en el servidor (faltan las claves de LiveKit).');
    conRuta('/clases/9/sala', '/clases/:id/sala', <SalaClase />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Entrar a la sala' })); });
    expect(screen.getByRole('alert').textContent).toMatch(/faltan las claves de LiveKit/);
    expect(salas).toHaveLength(0);
  });
});
