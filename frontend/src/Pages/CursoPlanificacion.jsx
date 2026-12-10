import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EncabezadoCurso, { useBaseGestion } from '../Componentes/EncabezadoCurso.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

const VACIO = { topicId: '', title: '', objectives: '', minutes: 45, notes: '' };

// Fase 5b (40): planes de clase del curso. La IA propone; el docente edita y, si quiere, lo convierte en lección.
export default function CursoPlanificacion() {
  const { id } = useParams();
  const base = useBaseGestion();
  const navegar = useNavigate();
  const curso = useDatos(`/courses/${id}`);
  const planes = useDatos(`/courses/${id}/lesson-plans`);
  const [datos, setDatos] = useState(VACIO);
  const [aviso, setAviso] = useState(null);
  const generar = useEnvio();
  const manual = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const temas = curso.datos.modules.flatMap((modulo) => modulo.topics);
  const cuerpo = () => ({
    title: datos.title.trim(), minutes: Number(datos.minutes), ...(datos.topicId ? { topicId: Number(datos.topicId) } : {}),
  });

  async function pedir(evento) {
    evento.preventDefault();
    setAviso(null);
    const respuesta = await generar.ejecutar(() => api.post(`/courses/${id}/lesson-plans/generate`, {
      ...cuerpo(), ...(datos.objectives.trim() ? { objectives: datos.objectives.trim() } : {}), ...(datos.notes.trim() ? { notes: datos.notes.trim() } : {}),
    }));
    if (!respuesta) return;
    if (!respuesta.data.plan) { setAviso(respuesta.data.message); return; }
    navegar(`${base}/planes/${respuesta.data.plan.id}`);
  }
  async function crearVacio() {
    const respuesta = await manual.ejecutar(() => api.post(`/courses/${id}/lesson-plans`, cuerpo()));
    if (respuesta) navegar(`${base}/planes/${respuesta.data.id}`);
  }
  const listo = datos.title.trim().length >= 3 && Number(datos.minutes) >= 15;

  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <Desplegable etiqueta="Nuevo plan de clase" sugerirAbierto={planes.datos?.length === 0}>
        <section className="tarjeta">
          <p className="tenue">La IA propone objetivos, una secuencia de inicio, desarrollo y cierre con tiempos, y cómo comprobar lo aprendido. Solo enlaza lecciones y materiales que ya existen en el curso. No escribas datos de estudiantes.</p>
          <form onSubmit={pedir}>
            <div className="fila-formulario">
              <Campo etiqueta="Clase" valor={datos.title} alCambiar={cambiar('title')} required minLength={3} maxLength={180} ayuda="Por ejemplo: Introducción a las fracciones." />
              <Campo etiqueta="Tema (opcional)" tipo="select" valor={datos.topicId} alCambiar={cambiar('topicId')}
                opciones={[{ valor: '', texto: 'Sin tema' }, ...temas.map((tema) => ({ valor: tema.id, texto: tema.title }))]} />
              <Campo etiqueta="Duración (minutos)" tipo="number" min={15} max={240} step={5} valor={datos.minutes} alCambiar={cambiar('minutes')} required />
            </div>
            <Campo etiqueta="Objetivos (opcional)" tipo="textarea" filas={2} valor={datos.objectives} alCambiar={cambiar('objectives')} maxLength={800} />
            <Campo etiqueta="Notas del grupo (opcional)" tipo="textarea" filas={2} valor={datos.notes} alCambiar={cambiar('notes')} maxLength={600}
              ayuda="Por ejemplo: grupo de 25, varios necesitan apoyo con la lectura. Sin nombres." />
            {generar.enviando && <BarraProgreso valor={null} etiqueta="Preparando el plan" estado="La IA está proponiendo la secuencia de la clase…" />}
            {aviso && <p className="aviso" role="status">{aviso}</p>}
            <MensajeError error={generar.error || manual.error} />
            <div className="acciones">
              <button type="submit" className="boton" disabled={!listo || generar.enviando} aria-busy={generar.enviando}>{generar.enviando ? 'Preparando…' : 'Proponer plan con IA'}</button>
              <button type="button" className="boton secundario" disabled={!listo || manual.enviando} onClick={crearVacio}>Crear plan vacío</button>
            </div>
          </form>
        </section>
      </Desplegable>

      <MensajeError error={planes.error} />
      {planes.cargando && !planes.datos && <Cargando />}
      {planes.datos?.length === 0 && <EstadoVacio ilustracion="tarea" titulo="Todavía no hay planes de clase" detalle="Propón uno con IA o crea uno vacío para escribirlo a mano." />}
      {planes.datos?.length > 0 && (
        <ul className="lista-planes">
          {planes.datos.map((plan) => (
            <li key={plan.id} className="tarjeta plan-item">
              <h2><Link to={`${base}/planes/${plan.id}`}>{plan.title}</Link></h2>
              <p className="tenue">
                {plan.minutes} min{plan.topicTitle ? ` · ${plan.topicTitle}` : ''} · {plan.status === 'ready' ? 'Lista' : 'Borrador'}
                {plan.aiGenerated && <> · <span className="chip-ia">Propuesto por IA</span></>}
                {plan.lessonId && ' · con lección creada'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
