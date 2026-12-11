import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import MedidorDominio, { porcentajeDominio } from '../Componentes/MedidorDominio.jsx';
import Recomendaciones from '../Componentes/Recomendaciones.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { fechaHoraCompleta } from '../utils/fechas.js';

// Muestra el dominio por tema y el historial de intentos del estudiante.
export default function EstudianteProgreso() {
  const cursos = useDatos('/courses?limit=100');
  const [elegido, setElegido] = useState('');
  const cursoId = elegido || cursos.datos?.[0]?.id || null;

  if (cursos.cargando) return <Cargando />;
  if (cursos.error) return <MensajeError error={cursos.error} />;
  if (cursos.datos.length === 0) {
    return (
      <>
        <h1>Mi progreso</h1>
        <EstadoVacio ilustracion="grafica" titulo="Aún no hay progreso que mostrar" detalle="Tu progreso aparecerá cuando estés matriculado en un curso y resuelvas evaluaciones." />
      </>
    );
  }

  return (
    <>
      <h1>Mi progreso</h1>
      <Campo etiqueta="Curso" tipo="select" valor={cursoId} alCambiar={setElegido}
        opciones={cursos.datos.map((curso) => ({ valor: curso.id, texto: curso.title }))} />
      <ProgresoDelCurso key={cursoId} cursoId={cursoId} />
    </>
  );
}

function ProgresoDelCurso({ cursoId }) {
  const dominio = useDatos(`/me/mastery?courseId=${cursoId}`);
  const recomendaciones = useDatos(`/me/recommendations?courseId=${cursoId}`);
  const intentos = useDatos(`/me/attempts?courseId=${cursoId}`);
  const temas = dominio.datos || [];
  const sinEvidencia = temas.filter((tema) => porcentajeDominio(tema.masteryScore) === null);
  return (
    <>
      <section className="tarjeta destacada" aria-labelledby="progreso-recomendaciones">
        <h2 id="progreso-recomendaciones">Recomendaciones para ti</h2>
        {recomendaciones.cargando && <Cargando texto="Cargando recomendaciones…" />}
        {recomendaciones.error && <>
          <MensajeError error={recomendaciones.error} />
          <button type="button" className="boton secundario" onClick={recomendaciones.recargar}>Reintentar</button>
        </>}
        {recomendaciones.datos?.length === 0 && <p className="tenue">Aún no hay recomendaciones para este curso.</p>}
        {recomendaciones.datos?.length > 0 && <Recomendaciones lista={recomendaciones.datos} soloLista />}
      </section>

      <section className="tarjeta">
        <h2>Dominio por tema</h2>
        <p className="tenue">Estimación calculada con tus respuestas recientes. No es una calificación oficial.</p>
        {dominio.cargando && <Cargando />}
        {dominio.datos?.length === 0 && <p className="tenue">Este curso aún no tiene temas.</p>}
        <MensajeError error={dominio.error} />
        {temas.filter((tema) => porcentajeDominio(tema.masteryScore) !== null)
          .map((tema) => <MedidorDominio key={tema.topicId} tema={tema} />)}
        {sinEvidencia.length > 0 && (
          <details className="ayuda-compacta">
            <summary>Temas sin evidencia suficiente ({sinEvidencia.length})</summary>
            <ul>{sinEvidencia.map((tema) => <li key={tema.topicId}>{tema.topicTitle}</li>)}</ul>
          </details>
        )}
      </section>

      <section className="tarjeta">
        <h2>Intentos enviados</h2>
        <MensajeError error={intentos.error} />
        {intentos.cargando && <Cargando />}
        {intentos.datos?.length === 0 && <p className="tenue">Todavía no has enviado evaluaciones en este curso.</p>}
        {intentos.datos?.length > 0 && (
          <div className="tabla-contenedor tabla-progreso">
            <table>
              <thead><tr><th>Evaluación</th><th>Puntaje</th><th>Resultado</th><th>Fecha</th><th></th></tr></thead>
              <tbody>
                {intentos.datos.map((intento) => (
                  <tr key={intento.attemptId}>
                    <td data-etiqueta="Evaluación">{intento.assessmentTitle}</td>
                    <td data-etiqueta="Puntaje">{intento.scorePct} %</td>
                    <td data-etiqueta="Resultado">{intento.passed ? 'Aprobado' : 'No aprobado'}</td>
                    <td data-etiqueta="Fecha">{fechaHoraCompleta(intento.submittedAt)}</td>
                    <td><Link to={`/estudiante/resultados/${intento.attemptId}`}>Ver revisión</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
