import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConnectionState, Room, RoomEvent, Track } from 'livekit-client';
import ApunteClase from '../Componentes/ApunteClase.jsx';
import { anunciar } from '../Componentes/Anunciador.jsx';
import { MensajeError } from '../Componentes/Estados.jsx';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';

// Eventos de la sala que cambian lo que se ve (quién está, sus cámaras, micrófonos y pantallas).
const EVENTOS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed,
  RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished,
  RoomEvent.ActiveSpeakersChanged, RoomEvent.ConnectionStateChanged, RoomEvent.AudioPlaybackStatusChanged,
];

// Traduce los errores del navegador y de la conexión a mensajes claros.
function mensajeDe(error) {
  const nombre = error?.name || '';
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') return 'El navegador no dio permiso para usar la cámara o el micrófono. Puedes permitirlo en la barra de direcciones y volver a intentarlo.';
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'No encontramos una cámara o un micrófono en este dispositivo.';
  if (nombre === 'NotReadableError') return 'Otra aplicación está usando la cámara o el micrófono.';
  return error?.message && /[áéíóúñ¿]/i.test(error.message) ? error.message : 'No se pudo conectar con la sala. Revisa tu conexión e inténtalo de nuevo.';
}

// Video de una fuente (cámara o pantalla) de una persona; se adjunta y se suelta con el elemento.
function VideoPista({ pista, nombre, pantalla }) {
  const ref = useRef(null);
  useEffect(() => {
    const elemento = ref.current;
    if (!pista || !elemento) return undefined;
    pista.attach(elemento);
    return () => { pista.detach(elemento); };
  }, [pista]);
  return <video ref={ref} className={pantalla ? 'video-pantalla' : 'video-camara'} autoPlay playsInline muted aria-label={pantalla ? `Pantalla compartida por ${nombre}` : `Cámara de ${nombre}`} />;
}

// El audio de las demás personas va en elementos ocultos (el propio nunca se reproduce).
function AudioPista({ pista }) {
  const ref = useRef(null);
  useEffect(() => {
    const elemento = ref.current;
    if (!pista || !elemento) return undefined;
    pista.attach(elemento);
    return () => { pista.detach(elemento); };
  }, [pista]);
  return <audio ref={ref} autoPlay />;
}

function Mosaico({ participante, local, hablando }) {
  const camara = participante.getTrackPublication(Track.Source.Camera);
  const pantalla = participante.getTrackPublication(Track.Source.ScreenShare);
  const micro = participante.getTrackPublication(Track.Source.Microphone);
  const nombre = participante.name || participante.identity;
  const camaraVisible = camara?.track && !camara.isMuted;
  const microActivo = micro?.track && !micro.isMuted;
  return (
    <>
      {pantalla?.track && (
        <figure className="mosaico pantalla">
          <VideoPista pista={pantalla.track} nombre={nombre} pantalla />
          <figcaption>Pantalla de {local ? 'ti' : nombre}</figcaption>
        </figure>
      )}
      <figure className={`mosaico ${hablando ? 'hablando' : ''}`}>
        {camaraVisible ? <VideoPista pista={camara.track} nombre={nombre} /> : <div className="sin-camara" aria-hidden="true">{nombre.slice(0, 1).toUpperCase()}</div>}
        <figcaption>
          {local ? `${nombre} (tú)` : nombre}
          <span className="solo-lector">{microActivo ? ', micrófono encendido' : ', micrófono apagado'}{hablando ? ', hablando' : ''}</span>
          {!microActivo && <span className="micro-apagado" aria-hidden="true"> · sin micrófono</span>}
        </figcaption>
        {!local && micro?.track && <AudioPista pista={micro.track} />}
      </figure>
    </>
  );
}

// Fase 6 (14): sala de video de MENTOR con LiveKit. Se entra con cámara y micrófono apagados salvo que
// la persona elija encenderlos; nada se graba. El token lo firma el servidor y solo sirve para esta clase.
export default function SalaClase() {
  const { id } = useParams();
  const salaRef = useRef(null);
  const [, setVersion] = useState(0);
  const [info, setInfo] = useState(null);
  const [preferencias, setPreferencias] = useState({ micro: false, camara: false });
  const [estado, setEstado] = useState('fuera');
  const [error, setError] = useState(null);
  const refrescar = useCallback(() => setVersion((valor) => valor + 1), []);

  const salir = useCallback(async () => {
    const sala = salaRef.current;
    salaRef.current = null;
    if (sala) await sala.disconnect();
    setEstado('fuera');
  }, []);
  useEffect(() => () => { salaRef.current?.disconnect(); }, []);

  async function entrar(evento) {
    evento.preventDefault();
    setError(null);
    setEstado('conectando');
    let datos;
    try {
      datos = (await api.post(`/sessions/${id}/join`)).data;
    } catch (fallo) {
      setError(fallo);
      setEstado('fuera');
      return;
    }
    if (datos.provider !== 'livekit') {
      setError(new Error('Esta clase usa un enlace externo. Vuelve a «Reuniones» y entra desde allí.'));
      setEstado('fuera');
      return;
    }
    setInfo(datos);
    const sala = new Room({ adaptiveStream: true, dynacast: true });
    salaRef.current = sala;
    for (const evento of EVENTOS) sala.on(evento, refrescar);
    sala.on(RoomEvent.ParticipantConnected, (persona) => anunciar(`${persona.name || 'Alguien'} entró a la sala.`));
    sala.on(RoomEvent.ParticipantDisconnected, (persona) => anunciar(`${persona.name || 'Alguien'} salió de la sala.`));
    sala.on(RoomEvent.Disconnected, () => { if (salaRef.current === sala) { salaRef.current = null; setEstado('fuera'); anunciar('Saliste de la sala.'); } });
    try {
      await sala.connect(datos.serverUrl, datos.token);
      setEstado('dentro');
      anunciar('Entraste a la sala.');
    } catch (fallo) {
      salaRef.current = null;
      setError(new Error(mensajeDe(fallo)));
      setEstado('fuera');
      return;
    }
    // Los permisos del navegador se piden solo si la persona eligió encender algo.
    try {
      if (preferencias.micro) await sala.localParticipant.setMicrophoneEnabled(true);
      if (preferencias.camara) await sala.localParticipant.setCameraEnabled(true);
    } catch (fallo) {
      setError(new Error(mensajeDe(fallo)));
    }
    refrescar();
  }

  async function alternar(fuente) {
    const sala = salaRef.current;
    if (!sala) return;
    setError(null);
    const yo = sala.localParticipant;
    try {
      if (fuente === 'micro') await yo.setMicrophoneEnabled(!yo.isMicrophoneEnabled);
      if (fuente === 'camara') await yo.setCameraEnabled(!yo.isCameraEnabled);
      if (fuente === 'pantalla') await yo.setScreenShareEnabled(!yo.isScreenShareEnabled);
    } catch (fallo) {
      if (fallo?.name !== 'NotAllowedError' || fuente !== 'pantalla') setError(new Error(mensajeDe(fallo)));
    }
    refrescar();
  }

  const sala = salaRef.current;
  const dentro = estado === 'dentro' && sala;
  const yo = dentro ? sala.localParticipant : null;
  const personas = dentro ? [sala.localParticipant, ...sala.remoteParticipants.values()] : [];
  const hablando = new Set(dentro ? sala.activeSpeakers.map((persona) => persona.identity) : []);
  const reconectando = dentro && sala.state === ConnectionState.Reconnecting;
  const pantallaCompartible = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

  return (
    <>
      <p><Link to="/reuniones">← Reuniones</Link></p>
      <h1>{info?.session.title ?? 'Sala de la clase'}</h1>
      {info && <p className="tenue">{fechaHora(info.session.startsAt)} · {info.session.durationMinutes} min{info.moderator ? ' · entras como docente' : ''}</p>}
      <p className="aviso pequeno">Sala de prueba de MENTOR. Nada se graba. La cámara y el micrófono solo se encienden si tú lo eliges.</p>
      {error && <MensajeError error={error} />}

      <div className="sala-clase">
        <section className="sala-video" aria-label="Video de la clase">
          {!dentro ? (
            <form className="tarjeta" onSubmit={entrar}>
              <h2 className="h3">Antes de entrar</h2>
              <label className="casilla"><input type="checkbox" checked={preferencias.micro} onChange={(evento) => setPreferencias({ ...preferencias, micro: evento.target.checked })} /> Entrar con el micrófono encendido</label>
              <label className="casilla"><input type="checkbox" checked={preferencias.camara} onChange={(evento) => setPreferencias({ ...preferencias, camara: evento.target.checked })} /> Entrar con la cámara encendida</label>
              <button type="submit" className="boton" disabled={estado === 'conectando'} aria-busy={estado === 'conectando'}>{estado === 'conectando' ? 'Conectando…' : 'Entrar a la sala'}</button>
            </form>
          ) : (
            <>
              {reconectando && <p className="aviso" role="status">Se perdió la conexión; intentando reconectar…</p>}
              {!sala.canPlaybackAudio && (
                <p className="aviso" role="status">El navegador bloqueó el sonido. <button type="button" className="boton secundario" onClick={() => sala.startAudio().then(refrescar)}>Activar el sonido</button></p>
              )}
              <p className="tenue pequeno" role="status">{personas.length} persona{personas.length === 1 ? '' : 's'} en la sala.</p>
              <div className="mosaicos">
                {personas.map((persona) => <Mosaico key={persona.identity} participante={persona} local={persona === yo} hablando={hablando.has(persona.identity)} />)}
              </div>
              <div className="controles-sala" role="toolbar" aria-label="Controles de la sala">
                <button type="button" className={`boton ${yo.isMicrophoneEnabled ? '' : 'secundario'}`} aria-pressed={yo.isMicrophoneEnabled} onClick={() => alternar('micro')}>Micrófono</button>
                <button type="button" className={`boton ${yo.isCameraEnabled ? '' : 'secundario'}`} aria-pressed={yo.isCameraEnabled} onClick={() => alternar('camara')}>Cámara</button>
                {pantallaCompartible && <button type="button" className={`boton ${yo.isScreenShareEnabled ? '' : 'secundario'}`} aria-pressed={yo.isScreenShareEnabled} onClick={() => alternar('pantalla')}>Compartir pantalla</button>}
                <button type="button" className="boton peligro" onClick={salir}>Salir de la sala</button>
              </div>
            </>
          )}
        </section>
        <aside className="tarjeta sala-apuntes" aria-label="Mis apuntes">
          <ApunteClase sesionId={id} filas={10} />
        </aside>
      </div>
    </>
  );
}
