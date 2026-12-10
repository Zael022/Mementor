import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Insignia, MensajeError } from './Estados.jsx';
import { useAhora } from '../hooks/useAhora.js';
import { useEstadoClase } from '../hooks/useEstadoClase.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora, partesDeTiempo } from '../utils/fechas.js';
import Retroalimentacion from './Retroalimentacion.jsx';
import UbicacionClase from './UbicacionClase.jsx';
import { MODALIDADES } from '../utils/mapas.js';

// Cuenta regresiva que se actualiza cada segundo.
export function CuentaRegresiva({ fecha }) {
  const ahora = useAhora(1000);
  const restante = new Date(fecha).getTime() - ahora;
  if (restante <= 0) return <span className="en-vivo">En curso</span>;
  const { dias, horas, minutos, segundos } = partesDeTiempo(restante);
  const cajas = dias > 0
    ? [[dias, 'días'], [horas, 'h'], [minutos, 'min']]
    : [[horas, 'h'], [minutos, 'min'], [segundos, 's']];

  return (
    <div className="cuenta" role="timer" aria-label="Tiempo restante para la clase">
      {cajas.map(([valor, unidad]) => (
        <span key={unidad}><strong>{String(valor).padStart(2, '0')}</strong>{unidad}</span>
      ))}
    </div>
  );
}

// Abre la reunión y registra la asistencia del estudiante.
export function useEntrarClase(sesion, alEntrar) {
  const { enviando, error, ejecutar } = useEnvio();
  const navegar = useNavigate();

  // La pestaña se abre en el mismo clic para que el navegador no la bloquee.
  async function entrar() {
    // Fase 6 (14): la sala propia se abre dentro de MENTOR; la página de la sala registra la asistencia.
    if (sesion.videoProvider === 'livekit') {
      navegar(`/clases/${sesion.id}/sala`);
      return;
    }
    const ventana = window.open('', '_blank');
    const respuesta = await ejecutar(() => api.post(`/sessions/${sesion.id}/join`));
    if (!respuesta) {
      ventana?.close();
      return;
    }
    if (ventana) {
      ventana.opener = null;
      ventana.location.href = respuesta.data.meetingUrl;
    } else {
      window.location.href = respuesta.data.meetingUrl;
    }
    alEntrar?.();
  }

  return { entrar, enviando, error };
}

// Tarjeta de una clase para el estudiante, con botón para entrar.
export function TarjetaSesion({ sesion, alEntrar, destacada = false }) {
  const { entrar, enviando, error } = useEntrarClase(sesion, alEntrar);
  // El botón se activa solo al abrirse la ventana, aunque la página lleve tiempo abierta.
  const { estado, puedeEntrar } = useEstadoClase(sesion);
  // Parte E: el lugar se muestra en texto; el mapa se abre a pedido para no cargar uno por tarjeta.
  const [verLugar, setVerLugar] = useState(destacada);
  const presencial = sesion.modality === 'in_person';

  return (
    <article className={`tarjeta sesion ${destacada ? 'destacada' : ''}`}>
      <div className="tarjeta-cabecera">
        <div>
          {sesion.courseTitle && <span className="pildora">{sesion.courseTitle}</span>}
          <h3>{sesion.title} <Insignia estado={estado} /></h3>
          <ul className="meta">
            <li>{fechaHora(sesion.startsAt)}</li>
            <li>{sesion.durationMinutes} min</li>
            {sesion.attended && <li className="texto-exito">Asistencia registrada</li>}
            {sesion.modality && sesion.modality !== 'virtual' && <li>{MODALIDADES[sesion.modality]}{sesion.location ? ` · ${sesion.location.label}` : ''}</li>}
          </ul>
          {sesion.description && <p>{sesion.description}</p>}
        </div>
        {(estado === 'upcoming' || estado === 'live') && <CuentaRegresiva fecha={sesion.startsAt} />}
      </div>
      <div className="acciones">
        {puedeEntrar && !presencial && <button type="button" className="boton" disabled={enviando} onClick={entrar}>{sesion.videoProvider === 'livekit' ? 'Entrar a la sala' : sesion.modality === 'hybrid' ? 'Entrar en línea' : 'Entrar a la clase'}</button>}
        {sesion.location && estado !== 'ended' && <button type="button" className="boton secundario" aria-expanded={verLugar} onClick={() => setVerLugar(!verLugar)}>{verLugar ? 'Ocultar lugar' : 'Ver lugar y cómo llegar'}</button>}
        {estado === 'upcoming' && !puedeEntrar && !presencial && <span className="tenue pequeno">El botón para entrar se activa 15 minutos antes.</span>}
        {sesion.recordingUrl && <a className="boton secundario" href={sesion.recordingUrl} target="_blank" rel="noopener noreferrer">Ver grabación</a>}
      </div>
      {verLugar && sesion.location && estado !== 'ended' && <UbicacionClase ubicacion={sesion.location} modalidad={sesion.modality} />}
      <MensajeError error={error} />
      {/* Parte C: al terminar, quien asistió (o tiene la grabación) puede dar retroalimentación. */}
      {estado === 'ended' && sesion.courseId && (sesion.attended || sesion.recordingUrl) && <Retroalimentacion cursoId={sesion.courseId} sessionId={sesion.id} />}
    </article>
  );
}
