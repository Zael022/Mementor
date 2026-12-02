import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { RECORDATORIO } from '../Componentes/PanelActividad.jsx';
import { useDatos } from '../hooks/useDatos.js';

// Dedicación por curso para la administración y la auditoría (Parte B): solo agregados, nunca datos individuales.
export default function DedicacionInstitucion() {
  const datos = useDatos('/institution/activity');
  return (
    <>
      <h1>Dedicación por curso</h1>
      <p className="tenue">Totales de los últimos 7 días de cada curso publicado. Por privacidad, aquí no hay datos de estudiantes individuales.</p>
      <p className="recordatorio-indicadores">{RECORDATORIO}</p>
      <MensajeError error={datos.error} />
      {datos.cargando && !datos.datos && <Cargando forma="lista" />}
      {datos.datos?.length === 0 && <p className="tenue">No hay cursos publicados.</p>}
      {datos.datos?.length > 0 && (
        <div className="tabla-desplazable">
          <table className="tabla">
            <thead><tr><th scope="col">Curso</th><th scope="col">Estudiantes</th><th scope="col">Activos esta semana</th><th scope="col">Minutos promedio</th><th scope="col">Prácticas</th><th scope="col">Entregas a tiempo</th></tr></thead>
            <tbody>
              {datos.datos.map((fila) => (
                <tr key={fila.course.id}>
                  <th scope="row">{fila.course.title} <span className="tenue pequeno">({fila.course.code})</span></th>
                  <td>{fila.students}</td><td>{fila.activeThisWeek}</td><td>{fila.averageWeekMinutes}</td><td>{fila.practiceWeek}</td>
                  <td>{fila.onTimeRate === null ? '—' : `${fila.onTimeRate} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
