import { Link, useNavigate, useParams } from 'react-router-dom';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import AvisoDiagnostico from '../Componentes/AvisoDiagnostico.jsx';
import { TarjetaSesion } from '../Componentes/ClasesEnVivo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import LecturasCurso from '../Componentes/LecturasCurso.jsx';
import { ListaMateriales } from '../Componentes/Materiales.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import { nombreVisible } from '../utils/nombres.js';

function estadoTarea(tarea) {
  if (tarea.gradePoints !== null) return `Calificada: ${tarea.gradePoints} de ${tarea.maxPoints}`;
  if (tarea.submitted) return 'Entregada';
  if (tarea.dueAt && new Date(tarea.dueAt) < new Date()) return 'Faltante';
  return 'Asignada';
}

// Partes J2 y J2b: curso del catálogo para quien aprende por su cuenta.
// Lecciones con su avance, tareas, evaluaciones, clases en vivo, lecturas, materiales, tutor y la sala del curso.
export default function AprendizCurso() {
  const { id } = useParams();
  const navegar = useNavigate();
  const curso = useDatos(`/courses/${id}`);
  const tareas = useDatos(`/courses/${id}/assignments`);
  const evaluaciones = useDatos(`/courses/${id}/assessments`);
  const sesiones = useDatos(`/courses/${id}/sessions`);
  const { enviando, error, ejecutar } = useEnvio();

  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const datos = curso.datos;
  const lecciones = datos.modules.flatMap((modulo) => modulo.topics.flatMap((tema) => tema.lessons));
  const hechas = lecciones.filter((leccion) => leccion.completed).length;
  const vigentes = (sesiones.datos || []).filter((sesion) => sesion.state === 'upcoming' || sesion.state === 'live');

  async function salir() {
    if (await ejecutar(() => api.delete(`/catalog/enrollments/${id}`))) navegar('/aprendiz/inicio');
  }

  return (
    <>
      <Link to="/aprendiz/inicio" className="volver">← Mis cursos</Link>
      <h1>{datos.title}</h1>
      {datos.teachers.length > 0 && <p className="tenue">Docentes: {datos.teachers.map((docente) => nombreVisible(docente.displayName, docente.email, 'Docente')).join(', ')}</p>}
      <BarraProgreso valor={lecciones.length ? Math.round((hechas / lecciones.length) * 100) : 0} etiqueta="Avance del curso"
        textoValor={`${hechas} de ${lecciones.length} lecciones completadas`} mostrarPorcentaje />
      <p>{hechas} de {lecciones.length} lecciones completadas</p>
      <AvisoDiagnostico cursoId={id} base="/aprendiz" />
      <p className="acciones">
        <Link className="boton secundario" to={`/aprendiz/tutor/${id}`}>Preguntar al tutor IA</Link>
        <Link className="boton secundario" to={`/foros/curso-${id}`}>Sala del curso</Link>
      </p>

      {vigentes.length > 0 && (
        <section aria-labelledby="titulo-clases">
          <h2 id="titulo-clases">Clases en vivo</h2>
          {vigentes.map((sesion, indice) => <TarjetaSesion key={sesion.id} sesion={sesion} destacada={indice === 0} alEntrar={sesiones.recargar} />)}
        </section>
      )}

      <h2>Lecciones</h2>
      {datos.modules.length === 0 && <p className="tenue">El curso todavía no tiene lecciones publicadas.</p>}
      {datos.modules.map((modulo) => (
        <section key={modulo.id} className="tarjeta">
          <h3>{modulo.title}</h3>
          {modulo.topics.map((tema) => (
            <div key={tema.id}>
              <h4>{tema.title}</h4>
              {tema.lessons.length === 0 ? <p className="tenue pequeno">Sin lecciones publicadas.</p> : (
                <ul>
                  {tema.lessons.map((leccion) => (
                    <li key={leccion.id}>
                      <Link to={`/aprendiz/lecciones/${leccion.id}`}>{leccion.title}</Link>
                      {leccion.completed && <span className="tenue pequeno"> · completada</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      ))}

      <h2>Tareas</h2>
      <MensajeError error={tareas.error} />
      {tareas.datos?.length === 0 && <EstadoVacio ilustracion="tarea" titulo="No hay tareas" detalle="Aparecerán aquí cuando tu docente las publique." />}
      {tareas.datos?.length > 0 && (
        <ul className="lista-cursos-aprendiz">
          {tareas.datos.map((tarea) => (
            <li key={tarea.id} className="tarjeta">
              <Link to={`/aprendiz/tareas/${tarea.id}`}>{tarea.title}</Link>
              <p className="tenue pequeno">{tarea.dueAt ? `Vence ${fechaHora(tarea.dueAt)}` : 'Sin fecha límite'} · {estadoTarea(tarea)}</p>
            </li>
          ))}
        </ul>
      )}

      <h2>Evaluaciones</h2>
      <MensajeError error={evaluaciones.error} />
      {evaluaciones.datos?.length === 0 && <EstadoVacio ilustracion="tarea" titulo="No hay evaluaciones" detalle="Aparecerán aquí cuando tu docente las publique." />}
      {evaluaciones.datos?.map((evaluacion) => (
        <article className="tarjeta" key={evaluacion.id}>
          <h3>{evaluacion.title}</h3>
          <p className="tenue pequeno">{evaluacion.questionCount} pregunta(s) · Intentos: {evaluacion.attemptsUsed} de {evaluacion.maxAttempts}{evaluacion.bestScorePct !== null ? ` · Mejor puntaje: ${evaluacion.bestScorePct} %` : ''}</p>
          <p className="acciones">
            {evaluacion.status === 'published' && evaluacion.attemptsUsed < evaluacion.maxAttempts && <Link className="boton" to={`/aprendiz/evaluaciones/${evaluacion.id}`}>Resolver</Link>}
            {evaluacion.lastAttemptId && <Link className="boton secundario" to={`/aprendiz/resultados/${evaluacion.lastAttemptId}`}>Último resultado</Link>}
          </p>
        </article>
      ))}

      <LecturasCurso cursoId={id} />

      <h2>Materiales</h2>
      <section className="tarjeta"><ListaMateriales cursoId={id} mostrarLeccion vacio="Este curso aún no tiene materiales." /></section>

      <MensajeError error={error} />
      <button type="button" className="boton secundario" onClick={salir} disabled={enviando}>Salir del curso</button>
    </>
  );
}
