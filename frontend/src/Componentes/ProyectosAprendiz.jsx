import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BarraProgreso from './BarraProgreso.jsx';
import Campo from './Campo.jsx';
import EstadoVacio from './EstadoVacio.jsx';
import { MensajeError } from './Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

export const ESTADO_PROYECTO = { active: { texto: 'En curso', clase: 'active' }, completed: { texto: 'Terminado', clase: 'processing' }, archived: { texto: 'Archivado', clase: 'disabled' } };

// Fase 5b (48): proyectos prácticos del aprendiz. La IA propone según tu nivel y tus objetivos; tú decides.
export default function ProyectosAprendiz({ intereses = [] }) {
  const proyectos = useDatos('/me/projects');
  const navegar = useNavigate();
  const [tema, setTema] = useState('');
  const [idea, setIdea] = useState('');
  const [aviso, setAviso] = useState(null);
  const generar = useEnvio();
  const manual = useEnvio();

  async function pedir(evento) {
    evento.preventDefault();
    setAviso(null);
    const respuesta = await generar.ejecutar(() => api.post('/me/projects/generate', { topic: tema.trim(), ...(idea.trim() ? { idea: idea.trim() } : {}) }));
    if (!respuesta) return;
    if (!respuesta.data.project) { setAviso(respuesta.data.message); return; }
    navegar(`/aprendiz/proyectos/${respuesta.data.project.id}`);
  }
  async function crearPropio() {
    const respuesta = await manual.ejecutar(() => api.post('/me/projects', {
      topic: tema.trim(), title: `Mi proyecto de ${tema.trim()}`.slice(0, 160), brief: idea.trim().length >= 10 ? idea.trim() : 'Describe aquí qué vas a construir y para qué.',
    }));
    if (respuesta) navegar(`/aprendiz/proyectos/${respuesta.data.id}`);
  }

  return (
    <>
      <form onSubmit={pedir} className="nuevo-proyecto">
        <Campo etiqueta="Tema del proyecto" valor={tema} alCambiar={setTema} required minLength={2} maxLength={120} list="temas-proyecto"
          ayuda="Se usa tu nivel en ese tema (si hiciste el diagnóstico) y tu tiempo semanal." />
        <datalist id="temas-proyecto">{intereses.map((interes) => <option key={interes} value={interes} />)}</datalist>
        <Campo etiqueta="Tu idea (opcional)" tipo="textarea" filas={2} valor={idea} alCambiar={setIdea} maxLength={400} ayuda="Por ejemplo: algo útil para mi trabajo. Sin datos personales." />
        {generar.enviando && <BarraProgreso valor={null} etiqueta="Preparando el proyecto" estado="La IA está proponiendo el proyecto y sus hitos…" />}
        {aviso && <p className="aviso" role="status">{aviso}</p>}
        <MensajeError error={generar.error || manual.error || proyectos.error} />
        <div className="acciones">
          <button type="submit" className="boton" disabled={generar.enviando || tema.trim().length < 2} aria-busy={generar.enviando}>{generar.enviando ? 'Preparando…' : 'Proponer proyecto'}</button>
          <button type="button" className="boton secundario" disabled={manual.enviando || tema.trim().length < 2} onClick={crearPropio}>Crear el mío</button>
        </div>
      </form>
      {proyectos.datos?.length === 0 && <EstadoVacio titulo="Todavía no tienes proyectos" ilustracion="libro" detalle="Un proyecto práctico es la mejor forma de aplicar lo que aprendes." />}
      {proyectos.datos?.length > 0 && (
        <ul className="lista-rutas">
          {proyectos.datos.map((proyecto) => (
            <li key={proyecto.id} className="ruta-item">
              <p><Link to={`/aprendiz/proyectos/${proyecto.id}`}>{proyecto.title}</Link> <span className={`insignia ${ESTADO_PROYECTO[proyecto.status]?.clase}`}>{ESTADO_PROYECTO[proyecto.status]?.texto}</span></p>
              <BarraProgreso valor={proyecto.progress.percent} etiqueta={`Avance de ${proyecto.title}`} textoValor={`${proyecto.progress.done} de ${proyecto.progress.total} hitos`} mostrarPorcentaje />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
