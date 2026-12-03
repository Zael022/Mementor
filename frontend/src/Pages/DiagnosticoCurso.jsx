import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { baseAlumno } from '../utils/cursos.js';
import { NOMBRES_FORMATO } from '../utils/diagnostico.js';

const RITMOS = [{ valor: 'relaxed', texto: 'Tranquilo' }, { valor: 'steady', texto: 'Constante' }, { valor: 'intensive', texto: 'Intensivo' }];
const sumarDias = (dias) => { const fecha = new Date(); fecha.setDate(fecha.getDate() + dias); return fecha.toISOString().slice(0, 10); };

// Parte J5a: diagnóstico inicial. Conocimientos previos (sin nota) y preferencias; el resultado es un plan
// sugerido y editable. No hay «estilos de aprendizaje»: los formatos solo ordenan, todos siguen disponibles.
export default function DiagnosticoCurso() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const base = baseAlumno(usuario.role);
  const diagnostico = useDatos(`/courses/${id}/diagnostic`);
  const [respondiendo, setRespondiendo] = useState(false);
  const [respuestas, setRespuestas] = useState({});
  const [horas, setHoras] = useState('3');
  const [ritmo, setRitmo] = useState('steady');
  const [formatos, setFormatos] = useState([]);
  const [metas, setMetas] = useState('');
  const [accesibilidad, setAccesibilidad] = useState('');
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if (diagnostico.cargando && !diagnostico.datos) return <Cargando />;
  if (diagnostico.error) return <MensajeError error={diagnostico.error} />;
  const datos = diagnostico.datos;
  const mio = datos.mine && !datos.mine.skipped ? datos.mine : null;
  const volver = <Link to={`${base}/cursos/${id}`} className="volver">← Volver al curso</Link>;
  if (!datos.enabled) return <>{volver}<Aviso>Este curso no tiene diagnóstico inicial.</Aviso></>;

  const alternarFormato = (formato) => setFormatos((previo) => (previo.includes(formato) ? previo.filter((item) => item !== formato) : [...previo, formato]));

  function empezar() {
    setRespuestas({});
    if (mio) {
      setHoras(String(mio.hoursPerWeek || 3)); setRitmo(mio.pace || 'steady'); setFormatos(mio.formats || []);
      setMetas(mio.goals || ''); setAccesibilidad(mio.accessibilityNeeds || '');
    }
    setMensaje(''); setRespondiendo(true);
  }

  async function enviar(evento) {
    evento.preventDefault();
    const cuerpo = {
      answers: Object.entries(respuestas).map(([questionId, optionId]) => ({ questionId: Number(questionId), optionId: Number(optionId) })),
      hoursPerWeek: Number(horas) || null, pace: ritmo, formats: formatos, goals: metas || null, accessibilityNeeds: accesibilidad || null,
    };
    if (await ejecutar(() => api.post(`/courses/${id}/diagnostic`, cuerpo))) { setRespondiendo(false); diagnostico.recargar(); }
  }

  async function borrar() {
    if (!window.confirm('¿Borrar tu diagnóstico de este curso? Podrás hacerlo de nuevo cuando quieras.')) return;
    if (await ejecutar(() => api.delete(`/courses/${id}/diagnostic`))) { setMensaje('Borramos tu diagnóstico.'); diagnostico.recargar(); }
  }

  // Integra el plan sugerido con el plan de estudio que ya existe (solo para el alumnado institucional).
  async function crearPlan() {
    const plan = mio.plan;
    const cuerpo = {
      targetDate: sumarDias(Math.max(1, plan.estimatedWeeks || 4) * 7), minutesPerSession: plan.studyPlan.minutesPerSession,
      studyDays: plan.studyPlan.studyDays, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    if (await ejecutar(() => api.post(`/courses/${id}/study-plan`, cuerpo))) setMensaje('Creamos tu plan de estudio con estas sugerencias. Lo encuentras en la sección «Plan» del curso.');
  }

  if (respondiendo) {
    return (
      <>
        {volver}
        <h1>Diagnóstico inicial</h1>
        <p className="tenue">No es un examen y no afecta tu nota. Si no sabes una respuesta, déjala en blanco.</p>
        <form onSubmit={enviar}>
          {datos.questions.length > 0 && (
            <section className="tarjeta">
              <h2>Lo que ya sabes</h2>
              {datos.questions.map((pregunta, indice) => (
                <fieldset key={pregunta.id} className="pregunta-diagnostico">
                  <legend>{indice + 1}. {pregunta.stem}</legend>
                  {pregunta.options.map((opcion) => (
                    <label key={opcion.id} className="casilla">
                      <input type="radio" name={`pregunta-${pregunta.id}`} checked={respuestas[pregunta.id] === opcion.id}
                        onChange={() => setRespuestas((previo) => ({ ...previo, [pregunta.id]: opcion.id }))} />
                      <span>{opcion.body}</span>
                    </label>
                  ))}
                  {respuestas[pregunta.id] && (
                    <button type="button" className="enlace-tactil pequeno" onClick={() => setRespuestas((previo) => { const copia = { ...previo }; delete copia[pregunta.id]; return copia; })}>No sé, dejar en blanco</button>
                  )}
                </fieldset>
              ))}
            </section>
          )}
          <section className="tarjeta">
            <h2>Cómo prefieres estudiar</h2>
            <Campo etiqueta="Horas por semana que puedes dedicar" tipo="number" min={1} max={60} valor={horas} alCambiar={setHoras} />
            <fieldset>
              <legend>Ritmo</legend>
              {RITMOS.map((opcion) => (
                <label key={opcion.valor} className="casilla">
                  <input type="radio" name="ritmo" checked={ritmo === opcion.valor} onChange={() => setRitmo(opcion.valor)} /> <span>{opcion.texto}</span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Formatos que te ayudan más (los demás seguirán disponibles)</legend>
              {datos.formats.map((formato) => (
                <label key={formato} className="casilla">
                  <input type="checkbox" checked={formatos.includes(formato)} onChange={() => alternarFormato(formato)} /> <span>{NOMBRES_FORMATO[formato]}</span>
                </label>
              ))}
            </fieldset>
            <Campo etiqueta="Tu meta con este curso (opcional)" valor={metas} alCambiar={setMetas} maxLength={500} />
            <Campo etiqueta="¿Necesitas algún apoyo de accesibilidad? (opcional)" valor={accesibilidad} alCambiar={setAccesibilidad} maxLength={500}
              ayuda="Por ejemplo: letra más grande, subtítulos o más tiempo. Tu docente solo ve cuántas personas pidieron apoyo, no qué escribiste." />
          </section>
          <MensajeError error={error} />
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>Ver mi plan sugerido</button>
            <button type="button" className="boton secundario" onClick={() => setRespondiendo(false)}>Cancelar</button>
          </div>
        </form>
      </>
    );
  }

  return (
    <>
      {volver}
      <h1>Diagnóstico inicial</h1>
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      <MensajeError error={error} />
      {!mio && (
        <section className="tarjeta">
          <p>{datos.intro || 'Unas preguntas sobre lo que ya sabes y cómo prefieres estudiar, para sugerirte por dónde empezar.'}</p>
          <p className="tenue">Toma de 5 a 10 minutos y no afecta tu nota.</p>
          <button type="button" className="boton" onClick={empezar}>Empezar</button>
        </section>
      )}
      {mio && (
        <section className="tarjeta" aria-labelledby="titulo-plan">
          <h2 id="titulo-plan">Tu plan sugerido</h2>
          <ul>{mio.plan.steps.map((paso) => <li key={paso}>{paso}</li>)}</ul>
          <p className="tenue pequeno">Es una sugerencia: puedes estudiar en el orden que quieras.</p>
          <div className="acciones">
            {usuario.role === 'student' && <button type="button" className="boton" disabled={enviando} onClick={crearPlan}>Crear mi plan de estudio con esto</button>}
            <button type="button" className="boton secundario" onClick={empezar}>Responder de nuevo</button>
            <button type="button" className="boton secundario" disabled={enviando} onClick={borrar}>Borrar mi diagnóstico</button>
          </div>
        </section>
      )}
    </>
  );
}
