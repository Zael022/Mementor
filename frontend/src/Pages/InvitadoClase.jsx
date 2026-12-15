import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ConnectionState, DisconnectReason, Room, RoomEvent } from 'livekit-client';
import { anunciar } from '../Componentes/Anunciador.jsx';
import ChatClase from '../Componentes/ChatClase.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { EVENTOS, Mosaico, mensajeDe } from '../Componentes/SalaVideo.jsx';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';

const Orbi = lazy(() => import('../Componentes/Orbi.jsx'));

// Entrada a una clase en vivo por enlace, sin cuenta. La persona invitada ve, escucha y escribe en el chat;
// el servidor le da un token de sala que no puede publicar micrófono, cámara ni pantalla.
const clave = (token) => `mentor-invitado:${token}`;
const leerGuardado = (token) => { try { return JSON.parse(sessionStorage.getItem(clave(token)) || 'null'); } catch { return null; } };

export default function InvitadoClase() {
  const { token } = useParams();
  const salaRef = useRef(null);
  const [, setVersion] = useState(0);
  const [invitacion, setInvitacion] = useState({ cargando: true });
  const [nombre, setNombre] = useState(() => leerGuardado(token)?.name ?? '');
  const [entrada, setEntrada] = useState(null);
  const [estado, setEstado] = useState('fuera');
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  // Si el docente lo sacó, esta pestaña no vuelve a ofrecer la entrada (el servidor también lo rechaza).
  const [retirado, setRetirado] = useState(() => Boolean(leerGuardado(token)?.removed));
  const refrescar = useCallback(() => setVersion((valor) => valor + 1), []);

  useEffect(() => {
    let vivo = true;
    api.get(`/guest-invitations/${encodeURIComponent(token)}`)
      .then((respuesta) => vivo && setInvitacion({ datos: respuesta.data }))
      .catch((fallo) => vivo && setInvitacion({ error: fallo }));
    return () => { vivo = false; };
  }, [token]);
  useEffect(() => () => { salaRef.current?.disconnect(); }, []);

  const acceso = entrada?.guestAccess;
  const cabeceras = { 'x-invitado': acceso };

  async function entrar(evento) {
    evento.preventDefault();
    setError(null);
    setAviso(null);
    setEstado('conectando');
    let datos;
    try {
      const previo = leerGuardado(token)?.access;
      datos = (await api.post(`/guest-invitations/${encodeURIComponent(token)}/join`, { name: nombre }, previo ? { headers: { 'x-invitado': previo } } : undefined)).data;
    } catch (fallo) {
      if (fallo.code === 'GUEST_REMOVED') {
        sessionStorage.setItem(clave(token), JSON.stringify({ ...leerGuardado(token), removed: true }));
        setRetirado(true);
      } else setError(fallo);
      setEstado('fuera');
      return;
    }
    sessionStorage.setItem(clave(token), JSON.stringify({ access: datos.guestAccess, name: datos.guest.name }));
    setEntrada(datos);
    const sala = new Room({ adaptiveStream: true, dynacast: true });
    salaRef.current = sala;
    for (const nombreEvento of EVENTOS) sala.on(nombreEvento, refrescar);
    sala.on(RoomEvent.ParticipantConnected, (persona) => anunciar(`${persona.name || 'Alguien'} entró a la sala.`));
    sala.on(RoomEvent.Disconnected, (motivo) => {
      if (salaRef.current !== sala) return;
      salaRef.current = null;
      setEstado('fuera');
      if (motivo === DisconnectReason.PARTICIPANT_REMOVED) {
        sessionStorage.setItem(clave(token), JSON.stringify({ ...leerGuardado(token), removed: true }));
        setRetirado(true);
      }
      anunciar('Saliste de la sala.');
    });
    try {
      await sala.connect(datos.serverUrl, datos.token);
      setEstado('dentro');
      anunciar('Entraste a la sala como invitado.');
    } catch (fallo) {
      salaRef.current = null;
      setError(new Error(mensajeDe(fallo)));
      setEstado('fuera');
    }
  }

  async function salir() {
    const sala = salaRef.current;
    salaRef.current = null;
    if (sala) await sala.disconnect();
    setEstado('fuera');
  }

  if (invitacion.cargando) return <main className="pagina-invitado"><Cargando /></main>;
  if (invitacion.error) {
    return (
      <main className="pagina-invitado">
        <EstadoVacio orbi="pensando" titulo="Este enlace no está disponible" detalle={invitacion.error.status === 404 ? 'El enlace no existe o el docente lo desactivó. Pide uno nuevo a quien te invitó.' : invitacion.error.message} />
      </main>
    );
  }

  const { session: clase, courseTitle, canJoin, opensAt } = invitacion.datos;
  const sala = salaRef.current;
  const dentro = estado === 'dentro' && sala;
  const personas = dentro ? [sala.localParticipant, ...sala.remoteParticipants.values()] : [];
  const hablando = new Set(dentro ? sala.activeSpeakers.map((persona) => persona.identity) : []);

  if (!dentro) {
    return (
      <main className="pagina-invitado">
        <section className="tarjeta entrada-invitado">
          <div className="entrada-orbi" aria-hidden="true"><Suspense fallback={null}><Orbi estado="saludo" ancho={110} animacion={1} viva /></Suspense></div>
          <p className="tenue pequeno">Invitación a una clase en vivo · {courseTitle}</p>
          <h1>{clase.title}</h1>
          <ul className="meta"><li>{fechaHora(clase.startsAt)}</li><li>{clase.durationMinutes} min</li></ul>
          {aviso && <p className="aviso" role="status">{aviso}</p>}
          {retirado ? (
            <p className="aviso" role="status">El docente te sacó de la sala. Si fue un error, pídele que te vuelva a invitar.</p>
          ) : clase.status === 'cancelled' ? <p className="aviso">Esta clase fue cancelada.</p> : (
            <form onSubmit={entrar}>
              <p className="tenue">Entrarás como invitado: podrás ver, escuchar y escribir en el chat de la clase. No usarás micrófono, cámara ni pantalla.</p>
              <div className="campo">
                <label htmlFor="nombre-invitado">Tu nombre (lo verá la clase)</label>
                <input id="nombre-invitado" value={nombre} required minLength={2} maxLength={60} autoComplete="name" onChange={(evento) => setNombre(evento.target.value)} />
              </div>
              {!canJoin && <p className="tenue pequeno">La sala abre el {fechaHora(opensAt)}. Vuelve a esa hora con este mismo enlace.</p>}
              <button type="submit" className="boton" disabled={estado === 'conectando' || nombre.trim().length < 2} aria-busy={estado === 'conectando'}>
                {estado === 'conectando' ? 'Conectando…' : 'Entrar como invitado'}
              </button>
              <p className="tenue pequeno">No necesitas cuenta. La clase no se graba.</p>
            </form>
          )}
          <MensajeError error={error} />
        </section>
      </main>
    );
  }

  return (
    <main className="pagina-invitado sala-de-invitado">
      <h1>{clase.title}</h1>
      <p className="tenue">{fechaHora(clase.startsAt)} · {clase.durationMinutes} min · entras como invitado</p>
      <p className="aviso pequeno">Entraste como invitado: puedes ver, escuchar y escribir en el chat. Tu nombre queda visible para la clase.</p>
      <div className="sala-clase">
        <section className="sala-video" aria-label="Video de la clase">
          {sala.state === ConnectionState.Reconnecting && <p className="aviso" role="status">Se perdió la conexión; intentando reconectar…</p>}
          {!sala.canPlaybackAudio && (
            <p className="aviso" role="status">El navegador bloqueó el sonido. <button type="button" className="boton secundario" onClick={() => sala.startAudio().then(refrescar)}>Activar el sonido</button></p>
          )}
          <p className="tenue pequeno" role="status">{personas.length} persona{personas.length === 1 ? '' : 's'} en la sala.</p>
          <div className="mosaicos">
            {personas.map((persona) => <Mosaico key={persona.identity} participante={persona} local={persona === sala.localParticipant} hablando={hablando.has(persona.identity)} />)}
          </div>
          <div className="controles-sala"><button type="button" className="boton peligro" onClick={salir}>Salir de la sala</button></div>
        </section>
        <aside className="tarjeta sala-apuntes" aria-label="Chat de la clase">
          <h2 className="h3">Chat</h2>
          <ChatClase sala={sala} tituloClase={clase.title}
            cargar={(despues) => api.get(`/guest-access/chat?after=${despues}`, { headers: cabeceras })}
            enviar={(cuerpo) => api.post('/guest-access/chat', { body: cuerpo }, { headers: cabeceras })} />
        </aside>
      </div>
    </main>
  );
}
