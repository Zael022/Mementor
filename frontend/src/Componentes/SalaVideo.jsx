import { useEffect, useRef } from 'react';
import { RoomEvent, Track } from 'livekit-client';

// Eventos de la sala que cambian lo que se ve (quién está, sus cámaras, micrófonos y pantallas).
export const EVENTOS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed,
  RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished,
  RoomEvent.ActiveSpeakersChanged, RoomEvent.ConnectionStateChanged, RoomEvent.AudioPlaybackStatusChanged,
];

// Traduce los errores del navegador y de la conexión a mensajes claros.
export function mensajeDe(error) {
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

// Rol con el que entró la persona (lo firma el servidor en el token de la sala).
export function rolDe(participante) {
  try { return JSON.parse(participante.metadata || '{}').rol ?? null; } catch { return null; }
}

const ETIQUETA_ROL = { docente: 'Docente', invitado: 'Invitado' };

export function Mosaico({ participante, local, hablando }) {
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
          <span className="mosaico-nombre">{local ? `${nombre} (tú)` : nombre}</span>
          {ETIQUETA_ROL[rolDe(participante)] && <span className={`insignia-rol ${rolDe(participante)}`}>{ETIQUETA_ROL[rolDe(participante)]}</span>}
          <span className="solo-lector">{microActivo ? ', micrófono encendido' : ', micrófono apagado'}{hablando ? ', hablando' : ''}</span>
          {!microActivo && <span className="micro-apagado" aria-hidden="true"> · sin micrófono</span>}
        </figcaption>
        {!local && micro?.track && <AudioPista pista={micro.track} />}
      </figure>
    </>
  );
}
