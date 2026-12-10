import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { anunciar } from '../Componentes/Anunciador.jsx';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { ESTADO_DIAGNOSTICO, NIVEL_TEXTO, RESULTADO } from '../utils/aprendizaje.js';

const DIFICULTAD = { 1: 'básica', 2: 'intermedia', 3: 'avanzada' };

// Texto de la respuesta correcta según el tipo de pregunta.
function textoCorrecto(retro, opciones) {
  if (retro.type === 'single') return opciones?.[retro.correct] ?? '';
  if (retro.type === 'multiple') return (retro.correct || []).map((indice) => opciones?.[indice]).filter(Boolean).join(', ');
  return String(retro.correct ?? '');
}

// Lo que se ve después de responder: resultado, respuesta correcta y explicación.
function Retroalimentacion({ retro, opciones, alSeguir, terminado }) {
  const boton = useRef(null);
  useEffect(() => { boton.current?.focus(); }, []);
  return (
    <div className={`retro-diagnostico ${retro.outcome}`} role="status">
      <p><strong>{RESULTADO[retro.outcome]}.</strong> {retro.outcome !== 'correct' && <>Respuesta esperada: <strong>{textoCorrecto(retro, opciones)}</strong>.</>}</p>
      {retro.explanation && <p>{retro.explanation}</p>}
      <button ref={boton} type="button" className="boton" onClick={alSeguir}>{terminado ? 'Ver mi resultado' : 'Siguiente pregunta'}</button>
    </div>
  );
}

// Una pregunta según su tipo. La clave nunca llega antes de responder.
function Pregunta({ diag, pregunta, alResponder, alEstado }) {
  const [valor, setValor] = useState(null);
  const [texto, setTexto] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  const idLeyenda = useId();
  const listo = pregunta.type === 'open' ? texto.trim().length > 0 : pregunta.type === 'multiple' ? valor?.length > 0 : valor !== null;
  const ruta = `/me/learning/diagnostics/${diag.id}/items/${pregunta.id}/answer`;

  async function enviar(cuerpo) {
    const respuesta = await ejecutar(() => api.post(ruta, cuerpo));
    if (respuesta) alResponder(respuesta.data, pregunta);
  }
  function responder(evento) {
    evento.preventDefault();
    enviar({ value: pregunta.type === 'open' ? texto.trim() : valor });
  }
  const alternar = (indice) => setValor((previo) => {
    const lista = previo ?? [];
    return lista.includes(indice) ? lista.filter((item) => item !== indice) : [...lista, indice].sort((a, b) => a - b);
  });

  return (
    <form onSubmit={responder} className="pregunta-diagnostico">
      <fieldset aria-describedby={`${idLeyenda}-ayuda`}>
        <legend>{pregunta.stem}</legend>
        <p id={`${idLeyenda}-ayuda`} className="tenue pequeno">
          {pregunta.skill} · dificultad {DIFICULTAD[pregunta.difficulty]}{pregunta.type === 'multiple' ? ' · puede haber varias correctas' : ''}
        </p>
        {pregunta.type === 'open' && <Campo etiqueta="Tu respuesta" tipo="textarea" filas={3} valor={texto} alCambiar={setTexto} maxLength={1500} ayuda="Después verás una respuesta de referencia y dirás cómo te fue." />}
        {pregunta.type === 'multiple' && pregunta.options.map((opcion, indice) => (
          <label key={opcion} className="opcion-diagnostico">
            <input type="checkbox" checked={valor?.includes(indice) ?? false} onChange={() => alternar(indice)} /> {opcion}
          </label>
        ))}
        {['single', 'true_false'].includes(pregunta.type) && pregunta.options.map((opcion, indice) => (
          <label key={opcion} className="opcion-diagnostico">
            <input type="radio" name={`pregunta-${pregunta.id}`} checked={pregunta.type === 'true_false' ? valor === (indice === 0) : valor === indice}
              onChange={() => setValor(pregunta.type === 'true_false' ? indice === 0 : indice)} /> {opcion}
          </label>
        ))}
      </fieldset>
      <MensajeError error={error} />
      <div className="acciones">
        <button type="submit" className="boton" disabled={!listo || enviando}>Responder</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={() => enviar({ dontKnow: true })}>No lo sé</button>
        <span className="acciones-derecha">
          <button type="button" className="enlace-boton" onClick={() => alEstado('paused')}>Pausar</button>
          <button type="button" className="enlace-boton" onClick={() => alEstado('postponed')}>Dejar para después</button>
        </span>
      </div>
    </form>
  );
}

// Autoevaluación de una pregunta abierta: se compara con la respuesta de referencia.
function Autoevaluacion({ diag, pregunta, pendiente, alResponder }) {
  const { enviando, error, ejecutar } = useEnvio();
  async function elegir(outcome) {
    const respuesta = await ejecutar(() => api.post(`/me/learning/diagnostics/${diag.id}/items/${pregunta.id}/self`, { outcome }));
    if (respuesta) alResponder(respuesta.data, pregunta);
  }
  return (
    <div className="pregunta-diagnostico">
      <p className="pregunta-enunciado">{pregunta.stem}</p>
      <Aviso>Respuesta de referencia: <strong>{pendiente.reference}</strong>{pendiente.explanation ? ` ${pendiente.explanation}` : ''}</Aviso>
      <p id="titulo-autoevaluacion">Compárala con la tuya. ¿Cómo te fue?</p>
      <div className="acciones" role="group" aria-labelledby="titulo-autoevaluacion">
        <button type="button" className="boton" disabled={enviando} onClick={() => elegir('correct')}>La tenía</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={() => elegir('partial')}>En parte</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={() => elegir('incorrect')}>No la tenía</button>
      </div>
      <MensajeError error={error} />
    </div>
  );
}

// Resultado: nivel por habilidad (no es una nota) y el camino para seguir.
function Resultado({ diag }) {
  const navegar = useNavigate();
  const { enviando, error, ejecutar } = useEnvio();
  const [aviso, setAviso] = useState(null);
  async function proponerRuta() {
    const respuesta = await ejecutar(() => api.post('/me/learning/routes/generate', { topic: diag.topic }));
    if (respuesta?.data.route) navegar(`/aprendiz/rutas/${respuesta.data.route.id}`);
    else if (respuesta) setAviso(respuesta.data.message);
  }
  return (
    <section className="tarjeta" aria-labelledby="titulo-resultado">
      <h2 id="titulo-resultado">Lo que ya sabes de {diag.topic}</h2>
      <p className="tenue">Es una estimación para orientar tu ruta, no una calificación. Puedes repetir el diagnóstico cuando quieras.</p>
      <ul className="lista-habilidades">
        {(diag.summary?.skills || []).map((habilidad) => (
          <li key={habilidad.skill}>
            <span><strong>{habilidad.skill}</strong> · {NIVEL_TEXTO[habilidad.level]}</span>
            <BarraProgreso valor={habilidad.score} etiqueta={`Estimación en ${habilidad.skill}`} textoValor={`${habilidad.score} de 100 según ${habilidad.questions} ${habilidad.questions === 1 ? 'pregunta' : 'preguntas'}`} mostrarPorcentaje tono="azul" />
          </li>
        ))}
      </ul>
      {enviando && <BarraProgreso valor={null} etiqueta="Preparando la ruta" estado="La IA está proponiendo los pasos…" />}
      <MensajeError error={error} />
      {aviso && <Aviso>{aviso}</Aviso>}
      <div className="acciones">
        <button type="button" className="boton" disabled={enviando} onClick={proponerRuta}>Proponer mi ruta con este resultado</button>
        <Link className="boton secundario" to="/aprendiz/aprendizaje">Volver a mi aprendizaje</Link>
      </div>
    </section>
  );
}

// Página del diagnóstico adaptativo: una pregunta a la vez, con «No lo sé», pausa y posponer.
export default function AprendizDiagnostico() {
  const { id } = useParams();
  const diag = useDatos(`/me/learning/diagnostics/${id}`);
  const [retro, setRetro] = useState(null);
  const cambio = useEnvio();

  async function cambiarEstado(status) {
    if (await cambio.ejecutar(() => api.patch(`/me/learning/diagnostics/${id}`, { status }))) {
      anunciar(status === 'in_progress' ? 'Diagnóstico retomado.' : status === 'paused' ? 'Diagnóstico en pausa.' : 'Lo dejaste para después.');
      setRetro(null); diag.recargar();
    }
  }
  // Después de responder, se muestra la retroalimentación; una abierta pide autoevaluación primero.
  function alResponder(datos, pregunta) {
    if (datos.awaitingSelfAssessment) { diag.recargar(); return; }
    setRetro({ ...datos.feedback, opciones: pregunta.options, terminado: datos.diagnostic.status === 'completed' });
  }
  const seguir = () => { setRetro(null); diag.recargar(); };

  if (diag.cargando && !diag.datos) return <Cargando texto="Cargando el diagnóstico…" />;
  if (diag.error) return <MensajeError error={diag.error} />;
  const datos = diag.datos;
  const estado = ESTADO_DIAGNOSTICO[datos.status];

  return (
    <>
      <p><Link to="/aprendiz/aprendizaje">← Mi aprendizaje</Link></p>
      <h1>Diagnóstico: {datos.topic}</h1>
      <p className="tenue">Las preguntas las propuso la IA y el servidor revisó sus claves. Si aciertas, la siguiente es más difícil; si no, más fácil. No hay nota.</p>
      <p><span className={`insignia ${estado?.clase}`}>{estado?.texto}</span></p>
      {datos.status !== 'completed' && (
        <BarraProgreso valor={Math.round((datos.answered / datos.maxQuestions) * 100)} etiqueta="Avance del diagnóstico" textoValor={`${datos.answered} de ${datos.maxQuestions} preguntas`} />
      )}
      <MensajeError error={cambio.error} />

      {['paused', 'postponed'].includes(datos.status) && (
        <section className="tarjeta">
          <p>{datos.status === 'paused' ? 'Pausaste el diagnóstico.' : 'Lo dejaste para después.'} Tus respuestas están guardadas; mientras tanto puedes seguir aprendiendo.</p>
          <button type="button" className="boton" disabled={cambio.enviando} onClick={() => cambiarEstado('in_progress')}>Retomar el diagnóstico</button>
        </section>
      )}

      {datos.status === 'in_progress' && (
        <section className="tarjeta" aria-label="Pregunta actual">
          {retro && <Retroalimentacion retro={retro} opciones={retro.opciones} terminado={retro.terminado} alSeguir={seguir} />}
          {!retro && datos.pendingFeedback && datos.current && <Autoevaluacion diag={datos} pregunta={datos.current} pendiente={datos.pendingFeedback} alResponder={alResponder} />}
          {!retro && !datos.pendingFeedback && datos.current && <Pregunta key={datos.current.id} diag={datos} pregunta={datos.current} alResponder={alResponder} alEstado={cambiarEstado} />}
        </section>
      )}

      {datos.status === 'completed' && (
        <>
          {retro && <section className="tarjeta"><Retroalimentacion retro={retro} opciones={retro.opciones} terminado alSeguir={seguir} /></section>}
          {!retro && <Resultado diag={datos} />}
        </>
      )}

      {datos.history?.length > 0 && datos.status !== 'in_progress' && (
        <details className="tarjeta historial-diagnostico">
          <summary>Ver mis respuestas ({datos.history.length})</summary>
          <ol>
            {datos.history.map((item) => (
              <li key={item.itemId}><strong>{item.stem}</strong> <span className="tenue">· {item.skill} · {RESULTADO[item.outcome]}</span>{item.explanation && <p className="pequeno">{item.explanation}</p>}</li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}
