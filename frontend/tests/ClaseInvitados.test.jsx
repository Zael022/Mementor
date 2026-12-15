import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChatClase from '../src/Componentes/ChatClase.jsx';
import InvitadoClase from '../src/Pages/InvitadoClase.jsx';

// Clases en vivo: chat con avisos para el docente y entrada de invitados por enlace (LiveKit simulado).
const { estado, responder, salas } = vi.hoisted(() => {
  const estado = { respuestas: {}, llamadas: [] };
  const responder = (metodo) => (ruta, cuerpo, opciones) => {
    // En GET el segundo argumento son las opciones.
    const [datos, extra] = metodo === 'GET' ? [undefined, cuerpo] : [cuerpo, opciones];
    estado.llamadas.push({ metodo, ruta, cuerpo: datos, cabeceras: extra?.headers });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`];
    if (respuesta instanceof Error) return Promise.reject(respuesta);
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(datos) : respuesta ?? { data: { messages: [], open: true } });
  };
  return { estado, responder, salas: [] };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => null }));
vi.mock('../src/Componentes/Orbi.jsx', () => ({ default: () => <span data-testid="orbi" /> }));
vi.mock('livekit-client', () => {
  class Room {
    constructor() {
      this.oyentes = {};
      this.state = 'connected';
      this.canPlaybackAudio = true;
      this.activeSpeakers = [];
      this.remoteParticipants = new Map();
      this.localParticipant = { identity: 'g7', name: 'Laura Rojas', metadata: '{"rol":"invitado"}', getTrackPublication: () => undefined, publishData: vi.fn(async () => {}) };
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
    ConnectionState: { Reconnecting: 'reconnecting' }, DisconnectReason: { PARTICIPANT_REMOVED: 4 },
  };
});

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; salas.length = 0; sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const mensaje = (id, extra) => ({ id, authorName: 'Laura Rojas', authorRole: 'invitado', body: '¿Se simplifican igual?', createdAt: '2026-12-15T16:05:00Z', mine: false, ...extra });

describe('Chat de la clase para el docente', () => {
  it('avisa cada mensaje nuevo aunque la pestaña esté oculta y permite marcarlo como atendido', async () => {
    const notificaciones = [];
    class NotificacionFalsa { constructor(titulo, opciones) { notificaciones.push({ titulo, ...opciones }); } }
    NotificacionFalsa.permission = 'granted';
    vi.stubGlobal('Notification', NotificacionFalsa);
    const sala = { oyentes: {}, on(evento, oyente) { (this.oyentes[evento] ||= []).push(oyente); }, off() {} };
    let respuesta = { data: { messages: [mensaje(1, { authorName: 'Docente', authorRole: 'docente', body: 'Bienvenidos', mine: true, pending: false })], open: true } };
    const cargar = vi.fn(async () => respuesta);
    const atender = vi.fn(async () => ({ data: { attended: 1 } }));
    const alSinLeer = vi.fn();
    document.title = 'MENTOR IA';
    render(<ChatClase esDocente sala={sala} cargar={cargar} enviar={vi.fn()} atender={atender} alSinLeer={alSinLeer} tituloClase="Fracciones" />);
    expect(await screen.findByText('Bienvenidos')).toBeTruthy();

    // Llega un mensaje mientras el docente está en otra pestaña (por ejemplo, compartiendo pantalla).
    const oculto = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    respuesta = { data: { messages: [mensaje(2, { pending: true })], open: true } };
    await act(async () => { sala.oyentes.DataReceived.forEach((oyente) => oyente(new Uint8Array(), null, 0, 'chat')); });
    expect(await screen.findByText('Nuevo mensaje de Laura Rojas')).toBeTruthy();
    expect(notificaciones).toEqual([expect.objectContaining({ titulo: 'Laura Rojas escribió en el chat', body: '¿Se simplifican igual?' })]);
    expect(document.title).toBe('(1) MENTOR IA');
    expect(alSinLeer).toHaveBeenLastCalledWith(1);
    oculto.mockRestore();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar como atendido' })); });
    expect(atender).toHaveBeenCalledWith({ messageId: 2 });
    expect(screen.queryByRole('button', { name: 'Marcar como atendido' })).toBeNull();
  });


  it('avisa el primer mensaje aunque la sala abra sin mensajes, y una sola vez aunque llegue repetido', async () => {
    const notificaciones = [];
    class NotificacionFalsa { constructor(titulo) { notificaciones.push(titulo); } }
    NotificacionFalsa.permission = 'granted';
    vi.stubGlobal('Notification', NotificacionFalsa);
    const sala = { oyentes: {}, on(evento, oyente) { (this.oyentes[evento] ||= []).push(oyente); }, off() {} };
    let respuesta = { data: { messages: [], open: true } };
    const cargar = vi.fn(async () => respuesta);
    render(<ChatClase esDocente sala={sala} cargar={cargar} enviar={vi.fn()} atender={vi.fn()} />);
    await waitFor(() => expect(cargar).toHaveBeenCalled());
    const oculto = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    respuesta = { data: { messages: [mensaje(5, { pending: true })], open: true } };
    const ping = () => sala.oyentes.DataReceived.forEach((oyente) => oyente(new Uint8Array(), null, 0, 'chat'));
    // Dos avisos cruzados traen el mismo mensaje: debe procesarse una sola vez.
    await act(async () => { ping(); ping(); });
    expect(await screen.findByText('Nuevo mensaje de Laura Rojas')).toBeTruthy();
    await act(async () => { ping(); });
    expect(notificaciones).toEqual(['Laura Rojas escribió en el chat']);
    expect(screen.getAllByText('¿Se simplifican igual?').filter((nodo) => nodo.closest('.chat-lista'))).toHaveLength(1);
    oculto.mockRestore();
  });
  it('el chat cerrado se puede leer, pero ya no escribir', async () => {
    render(<ChatClase cargar={async () => ({ data: { messages: [mensaje(3)], open: false } })} enviar={vi.fn()} />);
    expect(await screen.findByText('¿Se simplifican igual?')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/El chat se cerró al terminar la clase/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
  });
});

const conRuta = (ruta) => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path="/invitado/:token" element={<InvitadoClase />} /></Routes></MemoryRouter>);

describe('Entrada de invitados por enlace', () => {
  it('entra con su nombre, solo puede ver, escuchar y usar el chat', async () => {
    estado.respuestas['GET /guest-invitations/enlace-de-prueba-123456789'] = { data: { session: { title: 'Fracciones en vivo', startsAt: '2026-12-15T16:00:00Z', durationMinutes: 60, status: 'scheduled' }, courseTitle: 'Matemática 7°', canJoin: true, opensAt: '2026-12-15T15:45:00Z' } };
    estado.respuestas['POST /guest-invitations/enlace-de-prueba-123456789/join'] = { data: { guestAccess: 'acceso-secreto-del-invitado', guest: { id: 7, name: 'Laura Rojas' }, provider: 'livekit', serverUrl: 'wss://sala.livekit.test', token: 'token-invitado' } };
    conRuta('/invitado/enlace-de-prueba-123456789');
    expect(await screen.findByRole('heading', { name: 'Fracciones en vivo' })).toBeTruthy();
    expect(await screen.findByTestId('orbi')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Tu nombre (lo verá la clase)'), { target: { value: 'Laura Rojas' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Entrar como invitado' })); });

    expect(estado.llamadas.find((llamada) => llamada.ruta.endsWith('/join')).cuerpo).toEqual({ name: 'Laura Rojas' });
    expect(salas[0].connect).toHaveBeenCalledWith('wss://sala.livekit.test', 'token-invitado');
    expect(await screen.findByText(/Entraste como invitado/)).toBeTruthy();
    // Sin controles para publicar: ni micrófono, ni cámara, ni pantalla.
    for (const nombre of ['Micrófono', 'Cámara', 'Compartir pantalla']) expect(screen.queryByRole('button', { name: nombre })).toBeNull();
    expect(screen.getByText('Invitado')).toBeTruthy();
    await waitFor(() => expect(estado.llamadas.some((llamada) => llamada.ruta.startsWith('/guest-access/chat') && llamada.cabeceras?.['x-invitado'] === 'acceso-secreto-del-invitado')).toBe(true));
    // El acceso queda solo en esta pestaña del navegador.
    expect(JSON.parse(sessionStorage.getItem('mentor-invitado:enlace-de-prueba-123456789')).access).toBe('acceso-secreto-del-invitado');
  });

  it('un enlace desactivado lo explica sin mostrar nada de la clase', async () => {
    const error = new Error('Este enlace de invitado no existe o ya no está activo.');
    error.status = 404;
    estado.respuestas['GET /guest-invitations/viejo-enlace-1234567890123'] = error;
    conRuta('/invitado/viejo-enlace-1234567890123');
    expect(await screen.findByText('Este enlace no está disponible')).toBeTruthy();
    expect(screen.getByText(/el docente lo desactivó/)).toBeTruthy();
  });
});
