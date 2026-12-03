import { useState } from 'react';
import { useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { NOMBRES_FORMATO } from '../utils/diagnostico.js';

const RITMO = { relaxed: 'Tranquilo', steady: 'Constante', intensive: 'Intensivo' };
const OPCIONES_VACIAS = [{ body: '', isCorrect: true }, { body: '', isCorrect: false }];

// Parte J5a: el docente activa el diagnóstico, elige o escribe las preguntas y ve resultados en agregado.
export default function CursoDiagnostico() {
  const { id } = useParams();
  const curso = useDatos(`/courses/${id}`);
  const config = useDatos(`/courses/${id}/diagnostic/config`);
  const resultados = useDatos(`/courses/${id}/diagnostic/results`);
  const [intro, setIntro] = useState(null);
  const [enunciado, setEnunciado] = useState('');
  const [modulo, setModulo] = useState('');
  const [opciones, setOpciones] = useState(OPCIONES_VACIAS);
  const [delBanco, setDelBanco] = useState('');
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if ((curso.cargando && !curso.datos) || (config.cargando && !config.datos)) return <Cargando />;
  if (curso.error || config.error) return <MensajeError error={curso.error || config.error} />;
  const datos = config.datos;
  const modulos = [{ valor: '', texto: 'Sin módulo' }, ...datos.modules.map((item) => ({ valor: String(item.id), texto: item.title }))];
  const nombreModulo = (moduloId) => datos.modules.find((item) => item.id === moduloId)?.title ?? 'Sin módulo';

  async function accion(llamada, texto) {
    setMensaje('');
    if (await ejecutar(llamada)) { setMensaje(texto); config.recargar(); resultados.recargar(); return true; }
    return false;
  }
  const guardarConfig = (enabled) => accion(() => api.put(`/courses/${id}/diagnostic/config`, { enabled, intro: (intro ?? datos.intro) || null }), enabled ? 'El diagnóstico está activo.' : 'Guardado.');
  async function agregar(evento) {
    evento.preventDefault();
    const cuerpo = { stem: enunciado, moduleId: modulo ? Number(modulo) : null, options: opciones.filter((opcion) => opcion.body.trim()) };
    if (await accion(() => api.post(`/courses/${id}/diagnostic/questions`, cuerpo), 'Pregunta agregada.')) { setEnunciado(''); setOpciones(OPCIONES_VACIAS); }
  }
  const importar = () => accion(() => api.post(`/courses/${id}/diagnostic/questions/import`, { questionId: Number(delBanco), moduleId: modulo ? Number(modulo) : null }), 'Pregunta copiada de la evaluación.').then((ok) => ok && setDelBanco(''));

  const res = resultados.datos;
  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <h2>Diagnóstico inicial</h2>
      <p className="tenue">Conocimientos previos (sin nota) y preferencias de estudio. Quien cursa puede saltarlo, repetirlo o borrarlo.</p>
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      <MensajeError error={error} />

      <section className="tarjeta">
        <h3>{datos.enabled ? 'Activo' : 'Desactivado'}</h3>
        <Campo etiqueta="Mensaje de bienvenida (opcional)" valor={intro ?? datos.intro ?? ''} alCambiar={setIntro} maxLength={600} />
        <div className="acciones">
          <button type="button" className="boton" disabled={enviando} onClick={() => guardarConfig(!datos.enabled)}>{datos.enabled ? 'Desactivar' : 'Activar el diagnóstico'}</button>
          {datos.enabled && <button type="button" className="boton secundario" disabled={enviando} onClick={() => guardarConfig(true)}>Guardar mensaje</button>}
        </div>
        {datos.questions.length === 0 && <p className="tenue pequeno">Sin preguntas, el diagnóstico solo pregunta preferencias.</p>}
      </section>

      <section className="tarjeta">
        <h3>Preguntas ({datos.questions.length})</h3>
        <ol>
          {datos.questions.map((pregunta) => (
            <li key={pregunta.id}>
              <strong>{pregunta.stem}</strong> <span className="tenue pequeno">· {nombreModulo(pregunta.moduleId)}{pregunta.fromAssessment ? ' · copiada de una evaluación' : ''}</span>
              <ul>{pregunta.options.map((opcion) => <li key={opcion.id}>{opcion.body}{opcion.isCorrect ? ' ✓ correcta' : ''}</li>)}</ul>
              <button type="button" className="enlace-tactil pequeno" onClick={() => accion(() => api.delete(`/diagnostic-questions/${pregunta.id}`), 'Pregunta quitada.')}>Quitar</button>
            </li>
          ))}
        </ol>
        <Campo etiqueta="Módulo que mide la pregunta" tipo="select" valor={modulo} alCambiar={setModulo} opciones={modulos} />
        {datos.bank.length > 0 && (
          <div className="fila-campos">
            <Campo etiqueta="Copiar de una evaluación" tipo="select" valor={delBanco} alCambiar={setDelBanco}
              opciones={[{ valor: '', texto: 'Elige una pregunta' }, ...datos.bank.map((item) => ({ valor: String(item.id), texto: `${item.assessment}: ${item.stem}` }))]} />
            <button type="button" className="boton secundario" disabled={!delBanco || enviando} onClick={importar}>Copiar</button>
          </div>
        )}
        <form onSubmit={agregar}>
          <Campo etiqueta="Nueva pregunta" valor={enunciado} alCambiar={setEnunciado} maxLength={1000} required />
          <fieldset>
            <legend>Opciones (marca la correcta)</legend>
            {opciones.map((opcion, indice) => (
              <div key={indice} className="fila-opcion">
                <input type="radio" name="correcta" aria-label={`Correcta: respuesta ${indice + 1}`} checked={opcion.isCorrect}
                  onChange={() => setOpciones((previo) => previo.map((item, i) => ({ ...item, isCorrect: i === indice })))} />
                <Campo etiqueta={`Opción ${indice + 1}`} valor={opcion.body} alCambiar={(valor) => setOpciones((previo) => previo.map((item, i) => (i === indice ? { ...item, body: valor } : item)))} maxLength={500} />
              </div>
            ))}
            {opciones.length < 6 && <button type="button" className="enlace-tactil pequeno" onClick={() => setOpciones((previo) => [...previo, { body: '', isCorrect: false }])}>+ Otra opción</button>}
          </fieldset>
          <button type="submit" className="boton secundario" disabled={enviando}>Agregar pregunta</button>
        </form>
      </section>

      <section className="tarjeta">
        <h3>Resultados</h3>
        <MensajeError error={resultados.error} />
        {res && (res.total === 0 ? <p className="tenue">Todavía nadie respondió.</p> : (
          <>
            <p>{res.total} respuesta(s), {res.skipped} saltado(s). Horas por semana en promedio: {res.averageHours ?? '—'}. Pidieron apoyo de accesibilidad: {res.accessibilityRequests}.</p>
            <p>Formatos preferidos: {Object.entries(res.formats).map(([formato, cantidad]) => `${NOMBRES_FORMATO[formato]} (${cantidad})`).join(', ') || '—'}.
              Ritmo: {Object.entries(res.pace).map(([valor, cantidad]) => `${RITMO[valor]} (${cantidad})`).join(', ') || '—'}.</p>
            <table className="tabla">
              <thead><tr><th scope="col">Módulo</th><th scope="col">Respuestas</th><th scope="col">Promedio de conocimientos previos</th></tr></thead>
              <tbody>{res.modules.map((item) => <tr key={item.moduleId}><td>{item.title}</td><td>{item.responses}</td><td>{item.averagePct === null ? '—' : `${item.averagePct} %`}</td></tr>)}</tbody>
            </table>
            {res.people.length > 0 && (
              <table className="tabla">
                <caption className="tenue pequeno">Conocimientos previos por persona (las preferencias y necesidades solo se ven en agregado)</caption>
                <thead><tr><th scope="col">Persona</th><th scope="col">Acierto general</th></tr></thead>
                <tbody>{res.people.map((persona, indice) => <tr key={`${persona.name}-${indice}`}><td>{persona.name}</td><td>{persona.overallPct === null ? '—' : `${persona.overallPct} %`}</td></tr>)}</tbody>
              </table>
            )}
          </>
        ))}
      </section>
    </>
  );
}
