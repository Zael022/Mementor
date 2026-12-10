import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import Campo from './Campo.jsx';
import { Cargando, MensajeError } from './Estados.jsx';
import VentanaEmergente from './VentanaEmergente.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { fechaHora } from '../utils/fechas.js';

// Trabajo de un estudiante: sus tareas se pueden mandar a la IA; exámenes y quizzes solo se muestran,
// porque se corrigen solos en el servidor y la IA no participa en evaluaciones.
function TrabajoDelEstudiante({ cursoId, estudiante, alElegir, alVolver }) {
  const trabajo = useDatos(`/courses/${cursoId}/students/${estudiante.id}/work`);
  const datos = trabajo.datos;
  return (
    <>
      <button type="button" className="boton secundario pequeno" onClick={alVolver}>← Otros estudiantes</button>
      <h3 className="elegir-entrega-nombre">{nombreVisible(estudiante.displayName, estudiante.email)}</h3>
      {trabajo.cargando && <Cargando />}
      <MensajeError error={trabajo.error} />
      {datos && (
        <>
          <section aria-labelledby="titulo-tareas">
            <h4 id="titulo-tareas">Tareas entregadas</h4>
            {datos.assignments.length === 0 && <p className="tenue">No ha entregado tareas en este curso.</p>}
            <ul className="lista-simple">
              {datos.assignments.map((item) => (
                <li key={item.submissionId}>
                  <span>
                    <strong>{item.title}</strong>
                    <span className="tenue pequeno"> · {fechaHora(item.submittedAt)} · {item.gradePoints === null ? 'Por revisar' : `Calificada: ${item.gradePoints} de ${item.maxPoints}`}</span>
                  </span>
                  <button type="button" className="boton pequeno" onClick={() => alElegir({ submissionId: item.submissionId, texto: `${item.title} · ${nombreVisible(estudiante.displayName, estudiante.email)}` })}>
                    Usar con la IA<span className="solo-lector">: {item.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="titulo-examenes">
            <h4 id="titulo-examenes">Exámenes</h4>
            <p className="tenue pequeno">Se corrigen solos en el servidor; la IA no participa.</p>
            {datos.assessments.length === 0 ? <p className="tenue">Sin exámenes enviados.</p> : (
              <ul className="lista-simple">
                {datos.assessments.map((item) => (
                  <li key={item.attemptId}><span><strong>{item.title}</strong><span className="tenue pequeno"> · {fechaHora(item.submittedAt)}</span></span><span>{item.scorePct === null ? 'Sin nota' : `${Math.round(item.scorePct)} %`}</span></li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="titulo-quizzes">
            <h4 id="titulo-quizzes">Quizzes</h4>
            {datos.quizzes.length === 0 ? <p className="tenue">Sin quizzes jugados.</p> : (
              <ul className="lista-simple">
                {datos.quizzes.map((item) => (
                  <li key={item.playId}><span><strong>{item.title}</strong><span className="tenue pequeno"> · {fechaHora(item.finishedAt)}</span></span><span>{item.correctCount} de {item.totalQuestions} correctas</span></li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

// Ventana para elegir la entrega por estudiante: curso → estudiante → su trabajo.
export default function ElegirEntrega({ cursos, porRevisar, alElegir, alCerrar }) {
  const [cursoId, setCursoId] = useState(() => String(cursos?.[0]?.id ?? ''));
  const [estudiante, setEstudiante] = useState(null);
  const matriculas = useDatos(cursoId ? `/courses/${cursoId}/enrollments` : null);
  const activos = (matriculas.datos || []).filter((item) => item.status === 'active').map((item) => item.student);
  const pendientes = (id) => porRevisar.filter((item) => item.studentId === id && String(item.courseId) === cursoId).length;
  return (
    <VentanaEmergente titulo="Elegir estudiante y entrega" subtitulo="Las tareas van a la IA; exámenes y quizzes solo se muestran." alCerrar={alCerrar} cerrarAlTocarFuera>
      {estudiante ? (
        <TrabajoDelEstudiante cursoId={cursoId} estudiante={estudiante} alElegir={alElegir} alVolver={() => setEstudiante(null)} />
      ) : (
        <>
          <Campo etiqueta="Curso" tipo="select" valor={cursoId} alCambiar={(valor) => { setCursoId(valor); setEstudiante(null); }}
            opciones={(cursos || []).map((curso) => ({ valor: String(curso.id), texto: curso.title }))} />
          {matriculas.cargando && <Cargando />}
          <MensajeError error={matriculas.error} />
          {matriculas.datos && activos.length === 0 && <p className="tenue">Este curso no tiene estudiantes matriculados.</p>}
          <ul className="lista-simple elegir-entrega-estudiantes">
            {activos.map((item) => (
              <li key={item.id}>
                <button type="button" className="boton secundario" onClick={() => setEstudiante(item)}>
                  {nombreVisible(item.displayName, item.email)}
                  {pendientes(item.id) > 0 && <span className="insignia">{pendientes(item.id)} por revisar</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </VentanaEmergente>
  );
}
