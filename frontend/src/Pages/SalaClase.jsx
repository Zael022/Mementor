import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConnectionState, Room, RoomEvent } from 'livekit-client';
import { EVENTOS, Mosaico, mensajeDe } from '../Componentes/SalaVideo.jsx';
import ApunteClase from '../Componentes/ApunteClase.jsx';
import ChatClase from '../Componentes/ChatClase.jsx';
import { anunciar } from '../Componentes/Anunciador.jsx';
import { MensajeError } from '../Componentes/Estados.jsx';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';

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
  const [panel, setPanel] = useState('chat');
  const [sinLeer, setSinLeer] = useState(0);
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
        <aside className="tarjeta sala-apuntes">
          <div className="sala-pestanas" role="tablist" aria-label="Chat y apuntes">
            <button type="button" role="tab" id="pestana-chat" aria-controls="panel-chat" aria-selected={panel === 'chat'} onClick={() => setPanel('chat')}>
              Chat{sinLeer > 0 && <span className="contador">{sinLeer}<span className="solo-lector"> sin leer</span></span>}
            </button>
            <button type="button" role="tab" id="pestana-apuntes" aria-controls="panel-apuntes" aria-selected={panel === 'apuntes'} onClick={() => setPanel('apuntes')}>Mis apuntes</button>
          </div>
          <div role="tabpanel" id="panel-chat" aria-labelledby="pestana-chat" hidden={panel !== 'chat'}>
            <ChatClase sala={dentro ? sala : null} esDocente={Boolean(info?.moderator)} visible={panel === 'chat'} alAbrir={() => setPanel('chat')} alSinLeer={setSinLeer}
              tituloClase={info?.session.title} cargar={(despues) => api.get(`/sessions/${id}/chat?after=${despues}`)}
              enviar={(cuerpo) => api.post(`/sessions/${id}/chat`, { body: cuerpo })} atender={(cuerpo) => api.post(`/sessions/${id}/chat/attended`, cuerpo)} />
          </div>
          <div role="tabpanel" id="panel-apuntes" aria-labelledby="pestana-apuntes" hidden={panel !== 'apuntes'}>
            <ApunteClase sesionId={id} filas={10} />
          </div>
        </aside>
      </div>
    </>
  );
}
