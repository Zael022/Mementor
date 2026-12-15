import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomEvent } from 'livekit-client';
import { MensajeError } from './Estados.jsx';

// Chat de la clase en vivo. Los mensajes se guardan en el servidor; la sala de LiveKit solo avisa «hay mensajes nuevos»
// y, por si ese aviso no llega, se consulta cada pocos segundos. El docente recibe un aviso por cada mensaje
// aunque esté en otra pestaña o compartiendo pantalla (notificación del navegador, título de la pestaña y un sonido).
const CADA_MS = 4000;
const CADA_CERRADO_MS = 15000;
const AVISO_MS = 7000;
const TEMA = 'chat';
const ROLES = { docente: 'Docente', invitado: 'Invitado' };

const hora = (fecha) => new Date(fecha).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
const recortar = (texto, max = 120) => (texto.length > max ? `${texto.slice(0, max - 1)}…` : texto);
const pestanaOculta = () => document.visibilityState === 'hidden' || !document.hasFocus();

// Dos tonos cortos y suaves; si el navegador no deja reproducir audio, no pasa nada.
let audio = null;
function sonar() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const ahora = audio.currentTime;
    [660, 880].forEach((frecuencia, indice) => {
      const oscilador = audio.createOscillator();
      const volumen = audio.createGain();
      oscilador.frequency.value = frecuencia;
      volumen.gain.setValueAtTime(0.0001, ahora + indice * 0.14);
      volumen.gain.exponentialRampToValueAtTime(0.08, ahora + indice * 0.14 + 0.02);
      volumen.gain.exponentialRampToValueAtTime(0.0001, ahora + indice * 0.14 + 0.18);
      oscilador.connect(volumen).connect(audio.destination);
      oscilador.start(ahora + indice * 0.14);
      oscilador.stop(ahora + indice * 0.14 + 0.2);
    });
  } catch { /* Sin audio disponible. */ }
}

export default function ChatClase({ cargar, enviar, atender, sala, esDocente = false, visible = true, alAbrir, alSinLeer, tituloClase }) {
  const [mensajes, setMensajes] = useState([]);
  const [abierto, setAbierto] = useState(true);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [permiso, setPermiso] = useState(() => (typeof Notification === 'undefined' ? 'no' : Notification.permission));
  const ultimo = useRef(0);
  const cargado = useRef(false);
  const sinLeer = useRef(0);
  const lista = useRef(null);
  const visibleRef = useRef(visible);
  const tituloOriginal = useRef(typeof document === 'undefined' ? '' : document.title);
  const temporizadorAviso = useRef(0);

  const contarSinLeer = useCallback((valor) => {
    sinLeer.current = valor;
    alSinLeer?.(valor);
    document.title = valor > 0 && pestanaOculta() ? `(${valor}) ${tituloOriginal.current}` : tituloOriginal.current;
  }, [alSinLeer]);

  // Avisos del docente por cada mensaje nuevo de otra persona.
  const avisar = useCallback((nuevos) => {
    const ultimoNuevo = nuevos[nuevos.length - 1];
    setAviso(ultimoNuevo);
    clearTimeout(temporizadorAviso.current);
    temporizadorAviso.current = setTimeout(() => setAviso(null), AVISO_MS);
    if (pestanaOculta() || !visibleRef.current) sonar();
    if (pestanaOculta() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const nota = new Notification(`${ultimoNuevo.authorName} escribió en el chat`, {
          body: recortar(ultimoNuevo.body), tag: `mentor-chat-${tituloClase ?? ''}`, renotify: true,
        });
        nota.onclick = () => { window.focus(); alAbrir?.(); nota.close(); };
      } catch { /* Algunos navegadores solo permiten notificaciones desde un service worker. */ }
    }
  }, [alAbrir, tituloClase]);

  const traer = useCallback(async () => {
    try {
      const respuesta = await cargar(ultimo.current);
      const { messages: llegados = [], open = true } = respuesta?.data ?? {};
      setAbierto(open);
      setError(null);
      // La primera carga es historial (sin avisos); si dos consultas se cruzan, cada mensaje se procesa una sola vez.
      const primeraCarga = !cargado.current;
      cargado.current = true;
      const nuevos = llegados.filter((mensaje) => mensaje.id > ultimo.current);
      if (!nuevos.length) return;
      ultimo.current = Math.max(ultimo.current, ...nuevos.map((mensaje) => mensaje.id));
      setMensajes((previos) => {
        const vistos = new Set(previos.map((mensaje) => mensaje.id));
        return [...previos, ...nuevos.filter((mensaje) => !vistos.has(mensaje.id))];
      });
      const deOtros = nuevos.filter((mensaje) => !mensaje.mine);
      if (!primeraCarga && deOtros.length) {
        if (!visibleRef.current || pestanaOculta()) contarSinLeer(sinLeer.current + deOtros.length);
        if (esDocente) avisar(deOtros);
      }
    } catch (fallo) {
      setError(fallo);
    }
  }, [cargar, esDocente, avisar, contarSinLeer]);

  // Consulta periódica y aviso inmediato por la sala.
  useEffect(() => {
    let vivo = true;
    let temporizador = 0;
    const ciclo = async () => {
      await traer();
      if (vivo) temporizador = setTimeout(ciclo, abierto ? CADA_MS : CADA_CERRADO_MS);
    };
    ciclo();
    return () => { vivo = false; clearTimeout(temporizador); };
  }, [traer, abierto]);
  useEffect(() => {
    if (!sala) return undefined;
    const alRecibir = (carga, participante, tipo, tema) => { if (tema === TEMA) traer(); };
    sala.on(RoomEvent.DataReceived, alRecibir);
    return () => { sala.off(RoomEvent.DataReceived, alRecibir); };
  }, [sala, traer]);

  // Al volver a la pestaña o abrir el chat, los mensajes cuentan como leídos.
  useEffect(() => {
    visibleRef.current = visible;
    const alVolver = () => { if (!pestanaOculta() && visibleRef.current) contarSinLeer(0); };
    alVolver();
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => { document.removeEventListener('visibilitychange', alVolver); window.removeEventListener('focus', alVolver); };
  }, [visible, contarSinLeer]);
  useEffect(() => {
    const original = tituloOriginal.current;
    return () => { document.title = original; clearTimeout(temporizadorAviso.current); };
  }, []);

  // Baja al último mensaje si la persona ya estaba abajo.
  useEffect(() => {
    const elemento = lista.current;
    if (elemento && elemento.scrollHeight - elemento.scrollTop - elemento.clientHeight < 120) elemento.scrollTop = elemento.scrollHeight;
  }, [mensajes, visible]);

  async function mandar(evento) {
    evento.preventDefault();
    const cuerpo = texto.trim();
    if (!cuerpo || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const respuesta = await enviar(cuerpo);
      const mensaje = respuesta.data;
      ultimo.current = Math.max(ultimo.current, mensaje.id);
      setMensajes((previos) => (previos.some((fila) => fila.id === mensaje.id) ? previos : [...previos, mensaje]));
      setTexto('');
      // Aviso a la sala para que los demás lo vean al instante.
      sala?.localParticipant?.publishData(new TextEncoder().encode('nuevo'), { reliable: true, topic: TEMA }).catch(() => {});
      if (lista.current) requestAnimationFrame(() => { lista.current.scrollTop = lista.current.scrollHeight; });
    } catch (fallo) {
      setError(fallo);
    } finally {
      setEnviando(false);
    }
  }

  async function marcar(cuerpo) {
    try {
      await atender(cuerpo);
      setMensajes((previos) => previos.map((mensaje) => (cuerpo.all || mensaje.id === cuerpo.messageId ? { ...mensaje, pending: false } : mensaje)));
    } catch (fallo) {
      setError(fallo);
    }
  }

  async function pedirPermiso() {
    try { setPermiso(await Notification.requestPermission()); } catch { setPermiso('denied'); }
  }

  const pendientes = mensajes.filter((mensaje) => mensaje.pending).length;
  return (
    <div className="chat-clase">
      {esDocente && permiso === 'default' && (
        <p className="aviso pequeno">Activa los avisos del navegador para enterarte de cada mensaje aunque estés en otra pestaña o compartiendo pantalla.
          {' '}<button type="button" className="boton secundario pequeno" onClick={pedirPermiso}>Activar avisos</button></p>
      )}
      {esDocente && pendientes > 1 && (
        <p className="chat-resumen"><span>{pendientes} mensajes sin atender</span>
          <button type="button" className="boton-texto" onClick={() => marcar({ all: true })}>Marcar todos como atendidos</button></p>
      )}
      <ol className="chat-lista" ref={lista} role="log" aria-live="polite" aria-label="Mensajes del chat">
        {mensajes.length === 0 && <li className="tenue pequeno">Todavía no hay mensajes. Escribe tu duda o saludo.</li>}
        {mensajes.map((mensaje) => (
          <li key={mensaje.id} className={`chat-mensaje${mensaje.mine ? ' propio' : ''}${mensaje.pending ? ' sin-atender' : ''}`}>
            <div className="chat-autor">
              <span>{mensaje.mine ? 'Tú' : mensaje.authorName}{ROLES[mensaje.authorRole] && <span className={`insignia-rol ${mensaje.authorRole}`}>{ROLES[mensaje.authorRole]}</span>}</span>
              <time dateTime={mensaje.createdAt}>{hora(mensaje.createdAt)}</time>
            </div>
            <p>{mensaje.body}</p>
            {mensaje.pending && <button type="button" className="boton secundario pequeno" onClick={() => marcar({ messageId: mensaje.id })}>Marcar como atendido</button>}
          </li>
        ))}
      </ol>
      <MensajeError error={error} />
      {abierto ? (
        <form className="chat-form" onSubmit={mandar}>
          <label className="solo-lector" htmlFor="chat-texto">Mensaje para la clase</label>
          <input id="chat-texto" value={texto} maxLength={1000} placeholder="Escribe un mensaje para la clase" autoComplete="off" onChange={(evento) => setTexto(evento.target.value)} />
          <button type="submit" className="boton" disabled={enviando || !texto.trim()}>Enviar</button>
        </form>
      ) : <p className="tenue pequeno">El chat se cerró al terminar la clase. Los mensajes quedan guardados.</p>}
      {esDocente && aviso && (
        <div className="aviso-chat" role="status">
          <span className="punto" aria-hidden="true" />
          <strong>Nuevo mensaje de {aviso.authorName}</strong>
          <p>{recortar(aviso.body, 90)}</p>
          {!visible && alAbrir && <button type="button" className="boton-texto" onClick={() => { alAbrir(); setAviso(null); }}>Ver en el chat</button>}
        </div>
      )}
    </div>
  );
}
