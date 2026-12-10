import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';

const porcentaje = (valor) => (valor === null || valor === undefined ? '—' : `${valor} %`);

// Fase 4a: analítica académica de la institución, solo en agregado y con grupos mínimos.
export default function AnaliticaInstitucional() {
  const grupos = useDatos('/institution/groups');
  const [grupo, setGrupo] = useState('');
  const analitica = useDatos(`/institution/academic-analytics${grupo ? `?groupId=${grupo}` : ''}`);
  const datos = analitica.datos;

  return (
    <>
      <h1>Analítica académica</h1>
      <p className="tenue">
        Avance, calificación y asistencia por curso publicado. Por privacidad, solo hay promedios: un curso con menos de {datos?.minimumGroupSize ?? 3} estudiantes en la selección no muestra cifras.
      </p>
      <div className="fila-formulario">
        <Campo etiqueta="Grupo" tipo="select" valor={grupo} alCambiar={setGrupo}
          opciones={[{ valor: '', texto: 'Toda la institución' }, ...(grupos.datos || []).map((g) => ({ valor: String(g.id), texto: g.name }))]} />
        <a className="boton secundario" href={`/api/v1/reports/academic.csv${grupo ? `?groupId=${grupo}` : ''}`} download>Descargar CSV</a>
      </div>
      <MensajeError error={analitica.error || grupos.error} />
      {analitica.cargando && !datos && <Cargando forma="lista" />}
      {datos && (
        <>
          <div className="indicadores">
            <div className="tarjeta indicador"><span>Cursos publicados</span><strong>{datos.summary.courses}</strong></div>
            <div className="tarjeta indicador"><span>Avance promedio</span><strong>{porcentaje(datos.summary.completionPct)}</strong></div>
            <div className="tarjeta indicador"><span>Calificación promedio</span><strong>{porcentaje(datos.summary.averageScore)}</strong></div>
            <div className="tarjeta indicador"><span>Asistencia</span><strong>{porcentaje(datos.summary.attendanceRate)}</strong></div>
          </div>
          {datos.courses.length === 0 ? <EstadoVacio ilustracion="grafica" titulo="No hay cursos publicados" detalle="Las cifras aparecerán cuando haya cursos con estudiantes." /> : (
            <div className="tabla-contenedor">
              <table>
                <thead><tr><th scope="col">Curso</th><th scope="col">Estudiantes</th><th scope="col">Avance</th><th scope="col">Calificación</th><th scope="col">Asistencia</th></tr></thead>
                <tbody>
                  {datos.courses.map((fila) => (
                    <tr key={fila.course.id}>
                      <th scope="row">{fila.course.title} <span className="tenue pequeno">({fila.course.code})</span></th>
                      <td>{fila.students}</td>
                      {fila.suppressed || fila.students < datos.minimumGroupSize
                        ? <><td className="tenue">{fila.students === 0 ? 'Sin estudiantes en la selección' : 'Oculto: grupo demasiado pequeño'}</td><td className="tenue">—</td><td className="tenue">—</td></>
                        : <><td>{porcentaje(fila.completionPct)}</td><td>{porcentaje(fila.averageScore)}</td><td>{porcentaje(fila.attendanceRate)}</td></>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
