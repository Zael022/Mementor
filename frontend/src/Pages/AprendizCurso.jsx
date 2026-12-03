import { Link, useNavigate, useParams } from 'react-router-dom';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Parte J2: curso del catálogo para quien aprende por su cuenta: temario con sus lecciones y su avance.
export default function AprendizCurso() {
  const { id } = useParams();
  const navegar = useNavigate();
  const curso = useDatos(`/courses/${id}`);
  const { enviando, error, ejecutar } = useEnvio();

  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const datos = curso.datos;
  const lecciones = datos.modules.flatMap((modulo) => modulo.topics.flatMap((tema) => tema.lessons));
  const hechas = lecciones.filter((leccion) => leccion.completed).length;

  async function salir() {
    if (!window.confirm('¿Salir del curso? Podrás volver a matricularte desde el catálogo mientras haya cupo.')) return;
    if (await ejecutar(() => api.delete(`/catalog/enrollments/${id}`))) navegar('/aprendiz/inicio');
  }

  return (
    <>
      <Link to="/aprendiz/inicio" className="volver">← Mis cursos</Link>
      <h1>{datos.title}</h1>
      {datos.teachers.length > 0 && <p className="tenue">Docentes: {datos.teachers.map((docente) => docente.displayName).join(', ')}</p>}
      <p><progress max={lecciones.length || 1} value={hechas} aria-label="Avance del curso" /> {hechas} de {lecciones.length} lecciones completadas</p>
      {datos.modules.length === 0 && <p className="tenue">El curso todavía no tiene lecciones publicadas.</p>}
      {datos.modules.map((modulo) => (
        <section key={modulo.id} className="tarjeta">
          <h2>{modulo.title}</h2>
          {modulo.topics.map((tema) => (
            <div key={tema.id}>
              <h3>{tema.title}</h3>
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
      <MensajeError error={error} />
      <button type="button" className="boton secundario" onClick={salir} disabled={enviando}>Salir del curso</button>
    </>
  );
}
