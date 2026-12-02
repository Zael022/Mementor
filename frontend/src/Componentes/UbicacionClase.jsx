import { enlacesComoLlegar, MODALIDADES } from '../utils/mapas.js';
import Mapa from './Mapa.jsx';

// Botones «Cómo llegar»: abren Google Maps o Waze con el destino (nunca se envía la ubicación de la persona).
export function ComoLlegar({ punto, nombre }) {
  if (!punto) return null;
  const enlaces = enlacesComoLlegar(punto);
  return (
    <div className="acciones como-llegar" role="group" aria-label={`Cómo llegar a ${nombre}`}>
      <a className="boton" href={enlaces.google} target="_blank" rel="noopener noreferrer">Cómo llegar con Google Maps</a>
      <a className="boton secundario" href={enlaces.waze} target="_blank" rel="noopener noreferrer">Abrir en Waze</a>
    </div>
  );
}

// Accesibilidad del edificio en texto.
export function Accesibilidad({ edificio }) {
  if (!edificio) return null;
  const { ramp, elevator, accessibleRestroom } = edificio.accessibility;
  const lista = [ramp && 'rampa', elevator && 'ascensor', accessibleRestroom && 'baño accesible'].filter(Boolean);
  return <p className="pequeno">Accesibilidad: {lista.length ? lista.join(', ') : 'sin datos de rampa, ascensor ni baño accesible'}.</p>;
}

// Dónde es una clase presencial o híbrida: el texto siempre está, y el mapa es un apoyo que se carga aparte.
export default function UbicacionClase({ ubicacion, modalidad, conMapa = true }) {
  if (!ubicacion) return null;
  const { campus, building, classroom } = ubicacion;
  return (
    <section className="ubicacion-clase" aria-label={`Lugar de la clase: ${ubicacion.label}`}>
      <p><span className="pildora">{MODALIDADES[modalidad] ?? 'Presencial'}</span> <strong>{ubicacion.label}</strong>{classroom.floor ? ` · piso ${classroom.floor}` : ''}</p>
      <p className="pequeno">{campus.address}</p>
      {[campus.directions, building?.directions, classroom.directions].filter(Boolean).length > 0 && (
        <ol className="indicaciones">
          {[campus.directions, building?.directions, classroom.directions].filter(Boolean).map((texto) => <li key={texto}>{texto}</li>)}
        </ol>
      )}
      <Accesibilidad edificio={building} />
      {campus.accessNotes && <p className="pequeno">Acceso: {campus.accessNotes}</p>}
      {conMapa && <Mapa puntos={[{ ...ubicacion.point, etiqueta: ubicacion.label }]} etiqueta={`Mapa de ${ubicacion.label}`} />}
      <ComoLlegar punto={ubicacion.point} nombre={ubicacion.label} />
    </section>
  );
}
