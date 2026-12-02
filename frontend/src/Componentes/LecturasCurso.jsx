import { Link } from 'react-router-dom';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { MensajeError } from './Estados.jsx';

// «Lecturas del curso» (Parte G): libros de la biblioteca asignados por el docente.
export default function LecturasCurso({ cursoId, puedeEditar = false }) {
  const lecturas = useDatos(cursoId ? `/courses/${cursoId}/readings` : null);
  const { enviando, error, ejecutar } = useEnvio();
  if (!lecturas.datos?.length && !puedeEditar) return null;
  return (
    <section className="tarjeta lecturas-curso" aria-labelledby={`lecturas-${cursoId}`}>
      <h2 id={`lecturas-${cursoId}`}>Lecturas del curso</h2>
      {lecturas.datos?.length === 0 && <p className="tenue">Aún no hay lecturas. Asígnalas desde la <Link to="/biblioteca">biblioteca</Link>.</p>}
      <ul className="lista-simple">
        {lecturas.datos?.map((libro) => (
          <li key={libro.id}>
            <Link to={`/biblioteca/libros/${libro.id}/leer`}><strong>{libro.title}</strong></Link> <span className="tenue pequeno">{libro.authors} · {libro.format.toUpperCase()}{libro.allowDownload ? '' : ' · solo lectura en línea'}</span>
            {puedeEditar && <button type="button" className="boton-texto" disabled={enviando} onClick={() => ejecutar(() => api.delete(`/courses/${cursoId}/readings/${libro.id}`)).then(lecturas.recargar)}>Quitar</button>}
          </li>
        ))}
      </ul>
      <MensajeError error={error} />
    </section>
  );
}
