import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EncabezadoCurso, { useBaseGestion } from '../Componentes/EncabezadoCurso.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import Reportar from '../Componentes/Reportar.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { fechaHora } from '../utils/fechas.js';
import { CATEGORIAS_RETRO, NOMBRE_RETRO, aMinuto } from '../utils/comunidad.js';

// Retroalimentación de las clases para el docente (Parte C). Nunca muestra quién la escribió.
// Con menos de 3 respuestas se ven los comentarios, pero no promedios ni minutos agrupados.
function Detalle({ cursoId, clase, raiz }) {
  const consulta = clase.sessionId ? `sessionId=${clase.sessionId}` : `lessonId=${clase.lessonId}`;
  const detalle = useDatos(`/courses/${cursoId}/feedback/detail?${consulta}`);
  if (detalle.cargando && !detalle.datos) return <Cargando forma="tarjetas" />;
  if (detalle.error) return <MensajeError error={detalle.error} />;
  const datos = detalle.datos;
  const maximo = Math.max(1, ...(datos.stats?.timeline ?? []).map((tramo) => tramo.count));
  const tituloRespuesta = encodeURIComponent(`Sobre la clase «${datos.title}»`);

  return (
    <section className="tarjeta retro-detalle" aria-labelledby="titulo-retro-detalle">
      <h2 id="titulo-retro-detalle">{datos.title}</h2>
      <p className="tenue">{datos.responses} {datos.responses === 1 ? 'respuesta' : 'respuestas'} · sin nombres</p>
      {!datos.stats && (
        <p className="aviso info">Con menos de {datos.minimumForStats} respuestas no se muestran promedios ni minutos agrupados, para cuidar el anonimato.</p>
      )}
      {datos.stats && (
        <>
          <dl className="retro-resumen">
            <div><dt>Promedio</dt><dd>{datos.stats.averageRating ?? '—'}{datos.stats.averageRating != null && <span className="tenue pequeno"> de 5 ({datos.stats.ratings})</span>}</dd></div>
          </dl>
          <h3>Lo más marcado</h3>
          <ul className="retro-barras">
            {CATEGORIAS_RETRO.filter(([clave]) => datos.stats.categories[clave]).sort((a, b) => datos.stats.categories[b[0]] - datos.stats.categories[a[0]]).map(([clave, texto]) => (
              <li key={clave}>
                <span>{texto}</span>
                <meter min={0} max={datos.responses} value={datos.stats.categories[clave]} aria-label={`${texto}: ${datos.stats.categories[clave]} de ${datos.responses}`} />
                <strong>{datos.stats.categories[clave]}</strong>
              </li>
            ))}
          </ul>
          {datos.recorded && (
            <>
              <h3>Línea de tiempo del video</h3>
              {datos.stats.timeline.length === 0 && <p className="tenue">Nadie señaló un minuto exacto.</p>}
              <ol className="retro-linea">
                {datos.stats.timeline.map((tramo) => (
                  <li key={tramo.second} style={{ '--peso': tramo.count / maximo }}>
                    <span>{aMinuto(tramo.second)}–{aMinuto(tramo.second + 29)}</span>
                    <span className="retro-linea-barra" aria-hidden="true" />
                    <strong>{tramo.count} {tramo.count === 1 ? 'persona' : 'personas'}</strong>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
      <h3>Comentarios</h3>
      {datos.comments.length === 0 && <p className="tenue">No hay comentarios escritos.</p>}
      <ul className="retro-comentarios">
        {datos.comments.map((item) => (
          <li key={item.id}>
            {item.partText && <p className="tenue pequeno">Parte: {item.partText}</p>}
            {item.videoSecond != null && <p className="tenue pequeno">Minuto {aMinuto(item.videoSecond)}</p>}
            {item.comment && <p>{item.comment}</p>}
            <p className="pequeno">{item.categories.map((clave) => NOMBRE_RETRO[clave]).join(' · ')}</p>
            <Reportar ruta={`/feedback/${item.id}/report`} etiqueta="Reportar a la dirección" />
          </li>
        ))}
      </ul>
      <div className="acciones">
        <Link className="boton" to={`${raiz}/anuncios?titulo=${tituloRespuesta}`}>Responder a la clase</Link>
        <Link className="boton secundario" to={`${raiz}/contenidos`}>Crear material de repaso</Link>
      </div>
      <p className="tenue pequeno">La retroalimentación no cambia notas ni evalúa al docente: sirve para mejorar la clase.</p>
    </section>
  );
}

export default function CursoRetroalimentacion() {
  const { id } = useParams();
  const base = useBaseGestion();
  const curso = useDatos(`/courses/${id}`);
  const resumen = useDatos(`/courses/${id}/feedback`);
  const [elegida, setElegida] = useState(null);
  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const clases = resumen.datos?.classes ?? [];
  const clave = (clase) => (clase.sessionId ? `s${clase.sessionId}` : `l${clase.lessonId}`);
  const activa = clases.find((clase) => clave(clase) === elegida);

  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <p className="tenue">Lo que tus estudiantes dicen de cada clase en vivo y de cada lección con video. Siempre sin nombres.</p>
      <MensajeError error={resumen.error} />
      {resumen.cargando && !resumen.datos && <Cargando forma="lista" />}
      {resumen.datos && clases.length === 0 && (
        <EstadoVacio titulo="Aún no hay retroalimentación" detalle="Aparece cuando un estudiante opina sobre una clase a la que asistió o sobre una lección con video." />
      )}
      {clases.length > 0 && (
        <ul className="lista-simple retro-clases">
          {clases.map((clase) => (
            <li key={clave(clase)}>
              <button type="button" className="boton-texto" aria-expanded={elegida === clave(clase)} onClick={() => setElegida(elegida === clave(clase) ? null : clave(clase))}>
                {clase.title}
              </button>
              <span className="tenue pequeno"> · {clase.kind === 'session' ? `Clase en vivo${clase.date ? `, ${fechaHora(clase.date)}` : ''}` : 'Lección'} · {clase.responses} {clase.responses === 1 ? 'respuesta' : 'respuestas'}</span>
            </li>
          ))}
        </ul>
      )}
      {activa && <Detalle key={elegida} cursoId={id} clase={activa} raiz={`${base}/cursos/${id}`} />}
    </>
  );
}
