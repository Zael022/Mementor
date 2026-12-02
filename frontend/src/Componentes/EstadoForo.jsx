import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import { REGLAS_FORO } from '../utils/comunidad.js';
import { MensajeError } from './Estados.jsx';

// Avisos de moderación, suspensión y reglas de convivencia (se aceptan antes de publicar por primera vez).
export default function EstadoForo({ estado }) {
  const { enviando, error, ejecutar } = useEnvio();
  if (!estado.datos) return null;
  const { rulesAccepted, suspendedUntil, notices } = estado.datos;
  return (
    <>
      {suspendedUntil && <p className="aviso error" role="alert">Tu publicación en los foros está suspendida hasta el {fechaHora(suspendedUntil)}. Puedes seguir leyendo.</p>}
      {notices.length > 0 && (
        <div className="aviso info" role="status">
          <strong>Aviso de la dirección:</strong>
          <ul>{notices.map((aviso) => <li key={aviso.id}>{aviso.kind === 'warning' ? 'Advertencia' : 'Suspensión temporal'}{aviso.note ? `: ${aviso.note}` : ''}</li>)}</ul>
          <button type="button" className="boton secundario" disabled={enviando} onClick={() => ejecutar(() => api.post('/forums/notices/seen')).then(estado.recargar)}>Entendido</button>
        </div>
      )}
      {!rulesAccepted && (
        <section className="tarjeta reglas-foro" aria-labelledby="titulo-reglas">
          <h2 id="titulo-reglas">Reglas de convivencia</h2>
          <ul>{REGLAS_FORO.map((regla) => <li key={regla}>{regla}</li>)}</ul>
          <p className="tenue pequeno">Publicas con tu nombre visible dentro de tu sala. Un filtro revisa datos personales, insultos y enlaces sospechosos.</p>
          <button type="button" className="boton" disabled={enviando} onClick={() => ejecutar(() => api.post('/forums/rules/accept')).then(estado.recargar)}>Acepto las reglas</button>
          <MensajeError error={error} />
        </section>
      )}
    </>
  );
}
