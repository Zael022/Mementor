import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { anunciar } from '../Componentes/Anunciador.jsx';
import Celebracion from '../Componentes/Celebracion.jsx';
import Comentarios from '../Componentes/Comentarios.jsx';
import { useBaseGestion } from '../Componentes/EncabezadoCurso.jsx';
import { Aviso, Cargando, Insignia, MensajeError } from '../Componentes/Estados.jsx';
import Markdown from '../Componentes/Markdown.jsx';
import { ListaMateriales } from '../Componentes/Materiales.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { recordarAvance } from '../utils/avanceMapa.js';
import { MENSAJE_LECCION_COMPLETADA } from '../utils/mensajesMascota.js';
import { useLatidoActividad } from '../hooks/useLatidoActividad.js';
import Retroalimentacion from '../Componentes/Retroalimentacion.jsx';
import LeerEnVozAlta from '../Componentes/LeerEnVozAlta.jsx';
import { GestionVersiones, VersionesAlumno } from '../Componentes/VersionesLeccion.jsx';

// Página de una lección: video, lectura, materiales, avance y preguntas.
export default function Leccion() {
  const { id } = useParams();
  const { usuario } = useSesion();
  // Partes J2 y J2b: el aprendiz público lee, completa, comenta (solo con su curso) y pregunta al tutor; la retroalimentación de clases es del alumnado institucional.
  const esAprendiz = usuario.role === 'learner';
  const esEstudiante = usuario.role === 'student' || esAprendiz;
  const baseAlumno = esAprendiz ? '/aprendiz' : '/estudiante';
  const baseGestion = useBaseGestion();
  const leccion = useDatos(`/lessons/${id}`);
  // Tiempo activo en la lección (Parte B): solo estudiantes, con la pestaña visible e interacción reciente.
  useLatidoActividad(leccion.datos?.courseId, leccion.datos?.id);
  const { enviando, error, ejecutar } = useEnvio();
  const [logro, setLogro] = useState(null);

  if (leccion.cargando && !leccion.datos) return <Cargando />;
  if (leccion.error) return <MensajeError error={leccion.error} />;
  const datos = leccion.datos;
  const rutaLeccion = (otra) => (esEstudiante ? `${baseAlumno}/lecciones/${otra.id}` : `${baseGestion}/lecciones/${otra.id}`);
  // El estudiante vuelve al mapa del curso; quien gestiona, a sus contenidos.
  const rutaCurso = esAprendiz ? `/aprendiz/cursos/${datos.course.id}` : esEstudiante ? `/estudiante/cursos/${datos.course.id}?seccion=trabajo&ver=lecciones` : `${baseGestion}/cursos/${datos.course.id}/contenidos`;

  async function completar() {
    const respuesta = await ejecutar(() => api.post(`/lessons/${id}/complete`));
    if (!respuesta) return;
    const { rank, module } = respuesta.data;
    // Al volver al mapa, Orbi recorre el tramo desde esta lección hasta la siguiente parada.
    recordarAvance(datos.course.id, `leccion-${datos.id}`);
    if (rank?.rankedUp || module?.justCompleted) {
      setLogro({ leccion: id, rango: rank.after, subida: rank.rankedUp, modulo: module?.justCompleted ? module.title : null });
    } else {
      anunciar(MENSAJE_LECCION_COMPLETADA);
    }
    leccion.recargar();
  }

  return (
    <div className="lectura">
      <Link to={rutaCurso} className="volver">← Volver a {datos.course.title}</Link>
      <p className="tenue">Tema: {datos.topic.title} {!esEstudiante && <Insignia estado={datos.status} />}</p>
      {!esEstudiante && <Aviso>Así ven esta lección los estudiantes matriculados.</Aviso>}

      <article className="tarjeta">
        <h1>{datos.title}</h1>
        {datos.videoEmbedUrl && (
          <div className="video">
            <iframe src={datos.videoEmbedUrl} title={`Video de la lección ${datos.title}`} loading="lazy" allowFullScreen
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
        <Markdown texto={datos.bodyMd} />
        <LeerEnVozAlta texto={datos.bodyMd} titulo={datos.title} />
      </article>

      {/* Parte J5b: versiones con IA aprobadas por el docente (quien cursa) o su gestión (docente). */}
      {esEstudiante ? <VersionesAlumno leccionId={datos.id} /> : datos.canEdit && <GestionVersiones leccionId={datos.id} />}

      <section className="tarjeta">
        <h2>Materiales de la lección</h2>
        <ListaMateriales cursoId={datos.course.id} leccionId={datos.id} vacio="Esta lección no tiene materiales adjuntos." />
      </section>

      <MensajeError error={error} />
      {esEstudiante && (
        <div className="acciones">
          {datos.completed
            ? <Aviso tipo="exito">Lección completada.</Aviso>
            : <button type="button" className="boton" disabled={enviando} onClick={completar}>Marcar como completada</button>}
          {datos.completed && <Link className="boton" to={rutaCurso}>{esAprendiz ? 'Volver al curso' : 'Ver mi avance en el mapa'}</Link>}
          <Link className="boton secundario" to={`${baseAlumno}/tutor/${datos.course.id}`}>Preguntar al tutor IA</Link>
        </div>
      )}
      {logro?.leccion === id && <Celebracion rango={logro.rango} subida={logro.subida} modulo={logro.modulo} alCerrar={() => setLogro(null)} />}

      {esEstudiante && !esAprendiz && datos.videoEmbedUrl && <Retroalimentacion cursoId={datos.course.id} lessonId={datos.id} />}

      <nav className="navegacion-leccion" aria-label="Lecciones del curso">
        {datos.previous ? <Link to={rutaLeccion(datos.previous)}><small>Lección anterior</small>{datos.previous.title}</Link> : <span />}
        {datos.next ? <Link to={rutaLeccion(datos.next)}><small>Lección siguiente</small>{datos.next.title}</Link> : <span />}
      </nav>

      <Comentarios leccionId={datos.id} />
    </div>
  );
}
