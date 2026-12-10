import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { anunciar } from '../Componentes/Anunciador.jsx';
import { useBaseGestion } from '../Componentes/EncabezadoCurso.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

const FASES = [{ valor: 'inicio', texto: 'Inicio' }, { valor: 'desarrollo', texto: 'Desarrollo' }, { valor: 'cierre', texto: 'Cierre' }];
const pasoVacio = () => ({ phase: 'desarrollo', minutes: 10, activity: '', purpose: '' });

// Copia editable del plan (los recursos no se editan: son enlaces a contenido real del curso).
const borradorDe = (plan) => ({
  title: plan.title, minutes: plan.minutes, topicId: plan.topicId ? String(plan.topicId) : '',
  objectives: plan.plan.objectives?.length ? plan.plan.objectives : [''],
  sequence: (plan.plan.sequence ?? []).map((paso) => ({ ...paso, purpose: paso.purpose ?? '' })),
  check: plan.plan.check ?? '', differentiation: plan.plan.differentiation ?? '',
});

// Fase 5b (40): edición de un plan de clase y conversión en lección en borrador.
export default function PlanClase() {
  const { id } = useParams();
  const base = useBaseGestion();
  const navegar = useNavigate();
  const plan = useDatos(`/lesson-plans/${id}`);
  const curso = useDatos(plan.datos ? `/courses/${plan.datos.courseId}` : null);
  const [borrador, setBorrador] = useState(null);
  const guardar = useEnvio();
  const accion = useEnvio();

  useEffect(() => { if (plan.datos) setBorrador(borradorDe(plan.datos)); }, [plan.datos]);

  if (plan.cargando && !plan.datos) return <Cargando texto="Cargando el plan…" />;
  if (plan.error) return <MensajeError error={plan.error} />;
  if (!borrador) return <Cargando />;
  const datos = plan.datos;
  const temas = curso.datos?.modules.flatMap((modulo) => modulo.topics) ?? [];
  const suma = borrador.sequence.reduce((total, paso) => total + (Number(paso.minutes) || 0), 0);
  const cuadra = suma === Number(borrador.minutes);
  const cambiar = (campo) => (valor) => setBorrador((previo) => ({ ...previo, [campo]: valor }));
  const cambiarLista = (campo, indice, valor) => setBorrador((previo) => ({ ...previo, [campo]: previo[campo].map((item, posicion) => (posicion === indice ? valor : item)) }));
  const quitar = (campo, indice) => setBorrador((previo) => ({ ...previo, [campo]: previo[campo].filter((_, posicion) => posicion !== indice) }));

  async function guardarPlan(evento) {
    evento.preventDefault();
    const respuesta = await guardar.ejecutar(() => api.patch(`/lesson-plans/${id}`, {
      title: borrador.title.trim(), minutes: Number(borrador.minutes), topicId: borrador.topicId ? Number(borrador.topicId) : null,
      plan: {
        objectives: borrador.objectives.map((objetivo) => objetivo.trim()).filter(Boolean),
        sequence: borrador.sequence.map((paso) => ({ phase: paso.phase, minutes: Number(paso.minutes), activity: paso.activity.trim(), purpose: paso.purpose.trim() || null })),
        check: borrador.check.trim(), differentiation: borrador.differentiation.trim() || null,
      },
    }));
    if (respuesta) { anunciar('Plan guardado.'); plan.recargar(); }
  }
  async function crearLeccion() {
    const respuesta = await accion.ejecutar(() => api.post(`/lesson-plans/${id}/lesson`, borrador.topicId ? { topicId: Number(borrador.topicId) } : {}));
    if (respuesta) navegar(`${base}/lecciones/${respuesta.data.lessonId}`);
  }
  async function borrar() {
    if (!await confirmarAccion('¿Borrar este plan? No se puede deshacer.')) return;
    if (await accion.ejecutar(() => api.delete(`/lesson-plans/${id}`))) navegar(`${base}/cursos/${datos.courseId}/planificacion`);
  }

  return (
    <>
      <p><Link to={`${base}/cursos/${datos.courseId}/planificacion`}>← Planificación</Link></p>
      <h1>{datos.title}</h1>
      <p className="tenue">
        {datos.aiGenerated ? <><span className="chip-ia">Propuesto por IA</span> Revisa y ajusta todo antes de usarlo en clase.</> : 'Plan escrito a mano.'}
        {datos.lessonId && <> · <Link to={`${base}/lecciones/${datos.lessonId}`}>Ver la lección creada</Link></>}
      </p>

      <form className="tarjeta plan-clase" onSubmit={guardarPlan}>
        <div className="fila-formulario">
          <Campo etiqueta="Clase" valor={borrador.title} alCambiar={cambiar('title')} required minLength={3} maxLength={180} />
          <Campo etiqueta="Tema" tipo="select" valor={borrador.topicId} alCambiar={cambiar('topicId')}
            opciones={[{ valor: '', texto: 'Sin tema' }, ...temas.map((tema) => ({ valor: String(tema.id), texto: tema.title }))]} />
          <Campo etiqueta="Duración (minutos)" tipo="number" min={15} max={240} valor={borrador.minutes} alCambiar={cambiar('minutes')} required />
        </div>

        <fieldset>
          <legend>Objetivos</legend>
          {borrador.objectives.map((objetivo, indice) => (
            <div className="fila-lista" key={indice}>
              <Campo etiqueta={`Objetivo ${indice + 1}`} valor={objetivo} alCambiar={(valor) => cambiarLista('objectives', indice, valor)} maxLength={300} />
              {borrador.objectives.length > 1 && <button type="button" className="enlace-boton peligro" onClick={() => quitar('objectives', indice)}>Quitar <span className="solo-lector">objetivo {indice + 1}</span></button>}
            </div>
          ))}
          {borrador.objectives.length < 8 && <button type="button" className="enlace-boton" onClick={() => setBorrador((previo) => ({ ...previo, objectives: [...previo.objectives, ''] }))}>Agregar objetivo</button>}
        </fieldset>

        <fieldset>
          <legend>Secuencia</legend>
          <p className={cuadra ? 'tenue pequeno' : 'aviso pequeno'} role="status">Los tiempos suman {suma} de {Number(borrador.minutes) || 0} minutos.{cuadra ? '' : ' Ajústalos para que coincidan.'}</p>
          <ol className="secuencia-plan">
            {borrador.sequence.map((paso, indice) => (
              <li key={indice} className="paso-plan">
                <div className="fila-formulario">
                  <Campo etiqueta={`Momento ${indice + 1}`} tipo="select" valor={paso.phase} alCambiar={(valor) => cambiarLista('sequence', indice, { ...paso, phase: valor })} opciones={FASES} />
                  <Campo etiqueta={`Minutos del momento ${indice + 1}`} tipo="number" min={1} max={240} valor={paso.minutes} alCambiar={(valor) => cambiarLista('sequence', indice, { ...paso, minutes: valor })} />
                </div>
                <Campo etiqueta={`Actividad del momento ${indice + 1}`} tipo="textarea" filas={2} valor={paso.activity} alCambiar={(valor) => cambiarLista('sequence', indice, { ...paso, activity: valor })} maxLength={600} />
                <Campo etiqueta={`Para qué (momento ${indice + 1}, opcional)`} valor={paso.purpose} alCambiar={(valor) => cambiarLista('sequence', indice, { ...paso, purpose: valor })} maxLength={300} />
                {borrador.sequence.length > 1 && <button type="button" className="enlace-boton peligro" onClick={() => quitar('sequence', indice)}>Quitar <span className="solo-lector">momento {indice + 1}</span></button>}
              </li>
            ))}
          </ol>
          {borrador.sequence.length < 15 && <button type="button" className="enlace-boton" onClick={() => setBorrador((previo) => ({ ...previo, sequence: [...previo.sequence, pasoVacio()] }))}>Agregar momento</button>}
        </fieldset>

        <Campo etiqueta="Cómo comprobar lo aprendido" tipo="textarea" filas={2} valor={borrador.check} alCambiar={cambiar('check')} required maxLength={600} />
        <Campo etiqueta="Apoyos para quien necesita más o menos (opcional)" tipo="textarea" filas={2} valor={borrador.differentiation} alCambiar={cambiar('differentiation')} maxLength={600} />

        {datos.plan.resources?.length > 0 && (
          <section aria-label="Recursos del curso">
            <h2 className="h3">Recursos del curso</h2>
            <ul>{datos.plan.resources.map((recurso) => <li key={`${recurso.type}-${recurso.id}`}>{recurso.type === 'lesson' ? 'Lección' : 'Material'}: {recurso.title}</li>)}</ul>
          </section>
        )}
        <MensajeError error={guardar.error} />
        <button type="submit" className="boton" disabled={guardar.enviando || !cuadra}>Guardar plan</button>
      </form>

      <section className="tarjeta">
        <h2>Usar el plan</h2>
        {datos.lessonId
          ? <p>Ya creaste una lección con este plan. <Link to={`${base}/lecciones/${datos.lessonId}`}>Ábrela para completarla y publicarla</Link>.</p>
          : <p className="tenue">Crea una lección en borrador con los objetivos, la secuencia y la comprobación, en el tema elegido. Guarda antes los cambios del plan.</p>}
        <MensajeError error={accion.error} />
        <div className="acciones">
          {!datos.lessonId && <button type="button" className="boton secundario" disabled={accion.enviando || !borrador.topicId} onClick={crearLeccion}>Crear lección en borrador</button>}
          <button type="button" className="enlace-boton peligro" onClick={borrar}>Borrar el plan</button>
        </div>
        {!datos.lessonId && !borrador.topicId && <p className="tenue pequeno">Elige un tema para crear la lección.</p>}
      </section>
    </>
  );
}
