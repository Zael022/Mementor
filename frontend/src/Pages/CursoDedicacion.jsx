import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import PanelActividad, { RECORDATORIO } from '../Componentes/PanelActividad.jsx';
import { useDatos } from '../hooks/useDatos.js';

// Dedicación del curso para el docente (Parte B): una fila por estudiante (orden alfabético, sin ranking)
// y el detalle individual, que queda registrado en la bitácora.
function Detalle({ cursoId, estudianteId }) {
  const detalle = useDatos(`/courses/${cursoId}/activity/students/${estudianteId}`);
  if (detalle.cargando && !detalle.datos) return <Cargando forma="tarjetas" />;
  if (detalle.error) return <MensajeError error={detalle.error} />;
  return (
    <section className="detalle-dedicacion" aria-labelledby="titulo-detalle-dedicacion">
      <h2 id="titulo-detalle-dedicacion">{nombreVisible(detalle.datos.student.displayName, detalle.datos.student.email)}</h2>
      <PanelActividad datos={detalle.datos} />
    </section>
  );
}

export default function CursoDedicacion() {
  const { id } = useParams();
  const curso = useDatos(`/courses/${id}`);
  const resumen = useDatos(`/courses/${id}/activity`);
  const [estudiante, setEstudiante] = useState(null);
  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <p className="recordatorio-indicadores">{RECORDATORIO}</p>
      <p className="tenue">Cada estudiante ve lo mismo sobre sí en «Mi actividad». Abrir el detalle de una persona queda en la bitácora.</p>
      <a className="boton secundario" href={`/api/v1/courses/${id}/activity.csv`} download>Descargar CSV</a>
      <MensajeError error={resumen.error} />
      {resumen.cargando && !resumen.datos && <Cargando forma="lista" />}
      {resumen.datos?.length === 0 && <p className="tenue">No hay estudiantes matriculados.</p>}
      {resumen.datos?.length > 0 && (
        <div className="tabla-desplazable">
          <table className="tabla">
            <caption className="solo-lector">Actividad de los últimos 7 días por estudiante</caption>
            <thead>
              <tr><th scope="col">Estudiante</th><th scope="col">Minutos (7 días)</th><th scope="col">Días activos</th><th scope="col">Prácticas</th><th scope="col">Lecciones completadas</th><th scope="col">Preguntas al tutor</th><th scope="col">Entregas</th><th scope="col">Lectura (7 días / total)</th><th scope="col">Avisos</th></tr>
            </thead>
            <tbody>
              {resumen.datos.map((fila) => (
                <tr key={fila.student.id}>
                  <th scope="row"><button type="button" className="boton-texto" aria-expanded={estudiante === fila.student.id} onClick={() => setEstudiante(estudiante === fila.student.id ? null : fila.student.id)}>{nombreVisible(fila.student.displayName, fila.student.email)}</button></th>
                  <td>{fila.weekMinutes} <span className="tenue pequeno">(antes {fila.previousWeekMinutes})</span></td>
                  <td>{fila.activeDaysWeek}</td>
                  <td>{fila.practiceWeek}</td>
                  <td>{fila.lessonsCompletedWeek}</td>
                  <td>{fila.tutorQuestionsWeek}</td>
                  <td>{fila.onTime} a tiempo · {fila.late} tarde{fila.missing ? ` · ${fila.missing} sin entregar` : ''}</td>
                  <td>{fila.readingWeekMinutes ?? 0} min / {((fila.readingTotalMinutes ?? 0) / 60).toFixed(1).replace('.', ',')} h</td>
                  <td>{fila.alerts.length ? fila.alerts.map((alerta) => <span key={alerta.code} className="bloque">{alerta.text}</span>) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {estudiante && <Detalle key={estudiante} cursoId={id} estudianteId={estudiante} />}
    </>
  );
}
