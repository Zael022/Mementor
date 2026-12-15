import { useState } from 'react';
import { useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import RubricaTarea from '../Componentes/RubricaTarea.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, Insignia, MensajeError } from '../Componentes/Estados.jsx';
import CasillaAviso from '../Componentes/CasillaAviso.jsx';
import RevisionTarea from '../Componentes/RevisionTarea.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { aIso, fechaHora } from '../utils/fechas.js';
import { celebrarGuardado } from '../services/confirmacion.js';

const VACIO = { title: '', instructions: '', dueAt: '', maxPoints: 100, topicId: '' };

// Valor de un campo datetime-local a partir de una fecha ISO (hora local).
function aLocal(iso) {
  if (!iso) return '';
  const fecha = new Date(iso);
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Edita título, fecha e instrucciones. La casilla «Avisar» se marca sola si cambia la fecha o las instrucciones
// (cambios importantes) y queda desmarcada si solo se corrige el título; el docente puede cambiarla.
function EditarTarea({ tarea, alGuardar }) {
  const inicial = { title: tarea.title, dueAt: aLocal(tarea.dueAt), instructions: tarea.instructions };
  const [datos, setDatos] = useState(inicial);
  const [avisoElegido, setAvisoElegido] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  const importante = datos.dueAt !== inicial.dueAt || datos.instructions !== inicial.instructions;
  const avisar = avisoElegido ?? importante;
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function guardar(evento) {
    evento.preventDefault();
    const cambios = {};
    if (datos.title !== inicial.title) cambios.title = datos.title;
    if (datos.dueAt !== inicial.dueAt) cambios.dueAt = aIso(datos.dueAt);
    if (datos.instructions !== inicial.instructions) cambios.instructions = datos.instructions;
    if (!Object.keys(cambios).length) return;
    if (await ejecutar(() => api.patch(`/assignments/${tarea.id}`, { ...cambios, notify: avisar }))) { celebrarGuardado('¡Tarea guardada!'); alGuardar(); }
  }

  return (
    <form className="editar-tarea" onSubmit={guardar}>
      <div className="fila-formulario">
        <Campo etiqueta="Título" valor={datos.title} alCambiar={cambiar('title')} required minLength={2} maxLength={180} />
        <Campo etiqueta="Fecha de entrega" tipo="datetime-local" valor={datos.dueAt} alCambiar={cambiar('dueAt')} />
      </div>
      <Campo etiqueta="Instrucciones (admite Markdown)" tipo="textarea" filas={4} valor={datos.instructions} alCambiar={cambiar('instructions')} required />
      {tarea.status === 'published' && (
        <CasillaAviso activo={avisar} alCambiar={setAvisoElegido}
          ayuda={importante ? 'Cambiaste la fecha o las instrucciones: se recomienda avisar.' : 'Para correcciones menores (por ejemplo, una falta de ortografía) no hace falta avisar.'} />
      )}
      <button type="submit" className="boton secundario" disabled={enviando}>Guardar cambios</button>
      <MensajeError error={error} />
    </form>
  );
}

// Permite crear tareas, publicarlas y calificar las entregas.
export default function CursoTareas() {
  const { id } = useParams();
  const curso = useDatos(`/courses/${id}`);
  const tareas = useDatos(`/courses/${id}/assignments`);
  const [formulario, setFormulario] = useState(VACIO);
  const [abierta, setAbierta] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setFormulario((previo) => ({ ...previo, [campo]: valor }));

  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  // Temas del curso para ubicar la tarea en el mapa del estudiante (opcional).
  const temas = curso.datos.modules.flatMap((modulo) => modulo.topics.map((tema) => ({ id: tema.id, texto: `${modulo.title} · ${tema.title}` })));
  const opcionesTema = [{ valor: '', texto: 'Sin tema (va a «Tareas del curso»)' }, ...temas.map((tema) => ({ valor: tema.id, texto: tema.texto }))];

  async function accion(llamada) {
    const respuesta = await ejecutar(llamada);
    if (respuesta) tareas.recargar();
    return respuesta;
  }

  async function crear(evento) {
    evento.preventDefault();
    const respuesta = await accion(() => api.post(`/courses/${id}/assignments`, {
      title: formulario.title,
      instructions: formulario.instructions,
      dueAt: aIso(formulario.dueAt),
      maxPoints: Number(formulario.maxPoints),
      topicId: formulario.topicId ? Number(formulario.topicId) : null,
    }));
    if (respuesta) { setFormulario(VACIO); celebrarGuardado('¡Tarea creada!'); }
  }

  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <Desplegable etiqueta="Nueva tarea" sugerirAbierto={tareas.datos?.length === 0}>
        <form className="tarjeta" onSubmit={crear}>
          <div className="fila-formulario">
            <Campo etiqueta="Título" valor={formulario.title} alCambiar={cambiar('title')} required minLength={2} maxLength={180} />
            <Campo etiqueta="Fecha de entrega (opcional)" tipo="datetime-local" valor={formulario.dueAt} alCambiar={cambiar('dueAt')} />
            <Campo etiqueta="Puntos" tipo="number" min={1} max={1000} valor={formulario.maxPoints} alCambiar={cambiar('maxPoints')} required />
          </div>
          <Campo etiqueta="Tema en el mapa del curso (opcional)" tipo="select" valor={formulario.topicId} alCambiar={cambiar('topicId')} opciones={opcionesTema}
            ayuda="Con tema, la tarea aparece en el mapa justo después de las lecciones de ese tema." />
          <Campo etiqueta="Instrucciones (admite Markdown)" tipo="textarea" filas={4} valor={formulario.instructions} alCambiar={cambiar('instructions')} required />
          <button type="submit" className="boton" disabled={enviando}>Crear tarea</button>
          <p className="tenue pequeno">La tarea se crea como borrador; los estudiantes la ven cuando la publicas.</p>
          <MensajeError error={error} />
        </form>
      </Desplegable>

      <MensajeError error={tareas.error} />
      {tareas.cargando && !tareas.datos && <Cargando texto="Cargando las tareas…" forma="lista" />}
      {tareas.datos?.length === 0 && <EstadoVacio ilustracion="tarea" titulo="No hay tareas todavía" detalle="Crea la primera tarea con el formulario de arriba." />}
      {tareas.datos?.map((tarea) => (
        <article className="tarjeta con-desplegables" key={tarea.id}>
          <div className="tarjeta-cabecera">
            <div>
              <h3>{tarea.title} <Insignia estado={tarea.status} /></h3>
              <ul className="meta">
                <li>{tarea.dueAt ? `Entrega: ${fechaHora(tarea.dueAt)}` : 'Sin fecha límite'}</li>
                <li>{tarea.maxPoints} puntos</li>
                <li>{tarea.submissionCount} entrega(s), {tarea.pendingGradeCount} sin calificar</li>
              </ul>
              <div className="campo campo-compacto">
                <label htmlFor={`tema-tarea-${tarea.id}`}>Tema en el mapa del curso</label>
                <select id={`tema-tarea-${tarea.id}`} value={tarea.topicId ?? ''}
                  onChange={(evento) => accion(() => api.patch(`/assignments/${tarea.id}`, { topicId: evento.target.value ? Number(evento.target.value) : null }))}>
                  {opcionesTema.map((opcion) => <option key={opcion.valor} value={opcion.valor}>{opcion.texto}</option>)}
                </select>
              </div>
            </div>
            <div className="acciones">
              {tarea.status === 'draft'
                ? <button type="button" className="boton secundario" onClick={() => accion(() => api.patch(`/assignments/${tarea.id}`, { status: 'published' }))}>Publicar</button>
                : <button type="button" className="boton secundario" onClick={() => accion(() => api.patch(`/assignments/${tarea.id}`, { status: 'draft' }))}>Ocultar</button>}
              <button type="button" className="boton secundario" onClick={() => setAbierta(abierta === tarea.id ? null : tarea.id)}>
                {abierta === tarea.id ? 'Ocultar entregas' : 'Ver entregas'}
              </button>
              {tarea.submissionCount === 0 && (
                <button type="button" className="boton peligro" onClick={() => accion(() => api.delete(`/assignments/${tarea.id}`))}>Eliminar</button>
              )}
            </div>
          </div>
          <Desplegable etiqueta="Editar tarea">
            <EditarTarea tarea={tarea} alGuardar={tareas.recargar} />
          </Desplegable>
          {/* Fase 5b (42): rúbrica de la tarea, propuesta por IA o escrita a mano. */}
          <Desplegable etiqueta="Rúbrica">
            <RubricaTarea tarea={tarea} />
          </Desplegable>
          {abierta === tarea.id && <RevisionTarea tareaId={tarea.id} alCalificar={tareas.recargar} />}
        </article>
      ))}
    </>
  );
}
