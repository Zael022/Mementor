import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import CasillaAviso from './CasillaAviso.jsx';
import Campo from './Campo.jsx';
import { Cargando, MensajeError } from './Estados.jsx';
import Markdown from './Markdown.jsx';
import PanelActividad from './PanelActividad.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';

// Formulario para poner nota y retroalimentación a una entrega.
function Calificar({ entrega, maximo, alGuardar }) {
  const [nota, setNota] = useState(entrega.gradePoints ?? '');
  const [comentario, setComentario] = useState(entrega.feedback || '');
  const [avisar, setAvisar] = useState(true);
  const { enviando, error, ejecutar } = useEnvio();

  async function guardar(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.patch(`/submissions/${entrega.id}/grade`, { gradePoints: Number(nota), feedback: comentario || undefined, notify: avisar }));
    if (respuesta) alGuardar();
  }

  return (
    <form className="fila-formulario" onSubmit={guardar}>
      <Campo etiqueta={`Nota (0 a ${maximo})`} tipo="number" min={0} max={maximo} valor={nota} alCambiar={setNota} required />
      <Campo etiqueta="Retroalimentación" valor={comentario} alCambiar={setComentario} maxLength={5000} />
      <CasillaAviso activo={avisar} alCambiar={setAvisar} texto="Avisar al estudiante por correo" ayuda="El correo dice que hay una nueva calificación, sin la nota." />
      <button type="submit" className="boton secundario" disabled={enviando}>{entrega.gradePoints === null ? 'Calificar' : 'Actualizar nota'}</button>
      <MensajeError error={error} />
    </form>
  );
}

// Indicadores de dedicación junto a la nota (Parte B): se cargan solo al pedirlos (la consulta queda en la bitácora).
function ContextoDedicacion({ cursoId, estudianteId }) {
  const [abierto, setAbierto] = useState(false);
  const datos = useDatos(abierto ? `/courses/${cursoId}/activity/students/${estudianteId}` : null);
  return (
    <div className="contexto-dedicacion">
      <button type="button" className="boton-texto" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        {abierto ? 'Ocultar indicadores de dedicación' : 'Ver indicadores de dedicación'}
      </button>
      {abierto && (datos.cargando && !datos.datos ? <Cargando forma="lista" /> : <><MensajeError error={datos.error} /><PanelActividad datos={datos.datos} compacto /></>)}
    </div>
  );
}

// Muestra las entregas de cada estudiante matriculado.
export default function RevisionTarea({ tareaId, alCalificar }) {
  const { usuario } = useSesion();
  const tarea = useDatos(`/assignments/${tareaId}`);
  if (tarea.cargando && !tarea.datos) return <Cargando />;
  if (tarea.error) return <MensajeError error={tarea.error} />;
  const datos = tarea.datos;

  function actualizar() {
    tarea.recargar();
    alCalificar();
  }

  return (
    <div className="subpanel">
      <h4>Instrucciones</h4>
      <Markdown texto={datos.instructions} />
      <h4>Entregas</h4>
      {datos.students.length === 0 && <p className="tenue">No hay estudiantes matriculados en este curso.</p>}
      {datos.students.map((estudiante) => (
        <div className="entrega" key={estudiante.id}>
          <p><strong>{nombreVisible(estudiante.displayName, estudiante.email)}</strong> <span className="tenue pequeno">{estudiante.email}</span></p>
          {estudiante.submission ? (
            <>
              <p className="tenue pequeno">
                Enviada el {fechaHora(estudiante.submission.submittedAt)}
                {datos.dueAt && new Date(estudiante.submission.submittedAt) > new Date(datos.dueAt) ? ' · tardía' : ''}
              </p>
              <p>{estudiante.submission.body}</p>
              {estudiante.submission.linkUrl && <p><a href={estudiante.submission.linkUrl} target="_blank" rel="noopener noreferrer">Abrir enlace adjunto</a></p>}
              <Calificar entrega={estudiante.submission} maximo={datos.maxPoints} alGuardar={actualizar} />
              {usuario.role === 'teacher' && <ContextoDedicacion cursoId={datos.courseId} estudianteId={estudiante.id} />}
            </>
          ) : (
            <p className="tenue">Sin entregar.</p>
          )}
        </div>
      ))}
    </div>
  );
}
