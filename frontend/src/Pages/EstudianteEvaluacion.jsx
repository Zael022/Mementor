import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { useControlSalidas } from '../hooks/useControlSalidas.js';
import { useSesion } from '../context/SesionContext.jsx';
import { baseAlumno } from '../utils/cursos.js';
import { api } from '../services/api.js';

// Reglas del control de salidas en lenguaje claro (Parte H): se aceptan antes de empezar.
function ReglasSalida({ reglas }) {
  return (
    <section className="reglas-salida" aria-labelledby="titulo-reglas-salida">
      <h2 id="titulo-reglas-salida">Reglas de este examen</h2>
      <ul>{reglas.summary.map((texto) => <li key={texto}>{texto}</li>)}</ul>
      {reglas.steps.length > 0 && <ol>{reglas.steps.map((texto) => <li key={texto}>{texto}</li>)}</ol>}
      {reglas.fullscreen && <p className="pequeno">Tu docente pidió pantalla completa: puedes activarla al comenzar. En celulares puede no estar disponible.</p>}
    </section>
  );
}

// Aviso al volver a la pestaña: diálogo accesible con el foco puesto y anunciado por el lector de pantalla.
function DialogoSalida({ aviso, estado, alCerrar, pantallaCompleta }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current?.focus(); }, [aviso]);
  return (
    <div className="dialogo-fondo">
      <section className={`dialogo dialogo-salida ${aviso.consecuencia}`} role="alertdialog" aria-modal="true" aria-labelledby="titulo-dialogo-salida" aria-describedby="texto-dialogo-salida">
        <h2 id="titulo-dialogo-salida" tabIndex={-1} ref={titulo}>{aviso.consecuencia === 'warning' ? 'Advertencia' : 'Saliste de la pestaña del examen'}</h2>
        <p id="texto-dialogo-salida">
          {aviso.mensaje}
          {estado?.limit ? ` Salidas: ${estado.exitsCounted} de ${estado.limit}.` : ''}
        </p>
        <div className="acciones">
          {pantallaCompleta && !document.fullscreenElement && document.fullscreenEnabled && (
            <button type="button" className="boton secundario" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>Volver a pantalla completa</button>
          )}
          <button type="button" className="boton" onClick={alCerrar}>Entendido, seguir con el examen</button>
        </div>
      </section>
    </div>
  );
}

// Permite resolver un cuestionario y enviarlo para su corrección.
export default function EstudianteEvaluacion() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const base = baseAlumno(usuario.role); // Parte J2b: también para el aprendiz público
  const navegar = useNavigate();
  const evaluacion = useDatos(`/assessments/${id}`);
  const [intentoId, setIntentoId] = useState(null);
  const [respuestas, setRespuestas] = useState({});
  const [confirmando, setConfirmando] = useState(false);
  const [acepto, setAcepto] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();
  const reglas = evaluacion.datos?.exitControl ?? { mode: 'off' };
  const controlActivo = reglas.mode !== 'off';
  const lista = () => Object.entries(respuestas).map(([questionId, selectedOptionId]) => ({ questionId: Number(questionId), selectedOptionId }));
  const listaRef = useRef(lista);
  listaRef.current = lista;

  const { estado, aviso, cerrarAviso } = useControlSalidas({
    intentoId, activo: controlActivo, pantallaCompleta: reglas.fullscreen,
    obtenerRespuestas: () => listaRef.current(),
    alFinalizar: () => navegar(`${base}/resultados/${intentoId}`),
  });

  // Durante el examen no aparecen mascotas ni avisos que quiten el foco.
  useEffect(() => {
    if (!intentoId) return undefined;
    document.documentElement.dataset.examen = 'activo';
    return () => { delete document.documentElement.dataset.examen; };
  }, [intentoId]);

  // Las respuestas se guardan en el servidor mientras se responde (así una finalización entrega lo respondido).
  const primera = useRef(true);
  useEffect(() => {
    if (!intentoId) return undefined;
    if (primera.current) { primera.current = false; return undefined; }
    const espera = setTimeout(() => { api.put(`/attempts/${intentoId}/draft`, { answers: listaRef.current() }).catch(() => {}); }, 1500);
    return () => clearTimeout(espera);
  }, [respuestas, intentoId]);

  if (evaluacion.cargando && !evaluacion.datos) return <Cargando />;
  if (evaluacion.error) return <MensajeError error={evaluacion.error} />;
  const datos = evaluacion.datos;
  const restantes = datos.maxAttempts - datos.attemptsUsed;
  const sinResponder = datos.questions.filter((pregunta) => !respuestas[pregunta.id]).length;

  async function comenzar() {
    const respuesta = await ejecutar(() => api.post(`/assessments/${id}/attempts`, controlActivo ? { acceptExitRules: acepto } : {}));
    if (!respuesta) return;
    const nuevo = respuesta.data.attemptId;
    // Al continuar un intento se recuperan las respuestas guardadas.
    const guardado = await api.get(`/attempts/${nuevo}/state`).catch(() => null);
    if (guardado?.data.status === 'submitted') { navegar(`${base}/resultados/${nuevo}`); return; }
    setRespuestas(Object.fromEntries((guardado?.data.draftAnswers ?? []).map((item) => [item.questionId, item.selectedOptionId])));
    primera.current = true;
    setIntentoId(nuevo);
    if (controlActivo && reglas.fullscreen && document.fullscreenEnabled) document.documentElement.requestFullscreen?.().catch(() => {});
  }

  async function enviar() {
    const respuesta = await ejecutar(() => api.post(`/attempts/${intentoId}/submit`, { answers: lista() }));
    if (respuesta) {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      navegar(`${base}/resultados/${intentoId}`);
    }
  }

  return (
    <>
      {!intentoId && <Link to={`${base}/cursos/${datos.courseId}`} className="volver">← Volver al curso</Link>}
      <h1>{datos.title}</h1>
      <p className="tenue">{datos.questions.length} pregunta(s) · nota mínima {datos.passingScore} % · te quedan {restantes} intento(s)</p>
      <MensajeError error={error} />

      {!intentoId && (
        <section className="tarjeta">
          {datos.status !== 'published' && <Aviso>Esta evaluación ya no recibe intentos.</Aviso>}
          {datos.status === 'published' && restantes <= 0 && !datos.inProgressAttemptId && <Aviso>Ya usaste todos tus intentos.</Aviso>}
          {datos.status === 'published' && (restantes > 0 || datos.inProgressAttemptId) && (
            <>
              {controlActivo && <ReglasSalida reglas={reglas} />}
              {controlActivo && (
                <label className="casilla"><input type="checkbox" checked={acepto} onChange={(evento) => setAcepto(evento.target.checked)} /> Leí y acepto las reglas de este examen</label>
              )}
              <p>Al comenzar se registra un intento. Tus respuestas se guardan mientras respondes y podrás revisarlas antes de enviarlas.</p>
              <button type="button" className="boton" disabled={enviando || (controlActivo && !acepto && !datos.inProgressAttemptId)} onClick={comenzar}>
                {datos.inProgressAttemptId ? 'Continuar intento' : 'Comenzar intento'}
              </button>
            </>
          )}
        </section>
      )}

      {intentoId && controlActivo && (
        <p className="indicador-salidas" role="status">
          {estado?.limit ? `Salidas: ${estado.exitsCounted ?? 0} de ${estado.limit}` : `Salidas registradas: ${estado?.exitsCounted ?? 0}`}
          {estado?.penaltyPct ? ` · penalización: −${estado.penaltyPct} %` : ''}
        </p>
      )}

      {intentoId && (
        <form onSubmit={(evento) => { evento.preventDefault(); setConfirmando(true); }}>
          {datos.questions.map((pregunta, indice) => (
            <fieldset className="tarjeta pregunta" key={pregunta.id}>
              <legend>{indice + 1}. {pregunta.stem} <span className="tenue">({pregunta.points} pt)</span></legend>
              {pregunta.options.map((opcion) => (
                <label className="opcion" key={opcion.id}>
                  <input type="radio" name={`pregunta-${pregunta.id}`} checked={respuestas[pregunta.id] === opcion.id}
                    onChange={() => setRespuestas({ ...respuestas, [pregunta.id]: opcion.id })} />
                  <span>{opcion.body}</span>
                </label>
              ))}
            </fieldset>
          ))}
          {confirmando ? (
            <section className="tarjeta destacada" role="alertdialog" aria-label="Confirmar envío">
              <p>
                {sinResponder > 0 ? `Tienes ${sinResponder} pregunta(s) sin responder; contarán como incorrectas. ` : ''}
                ¿Enviar el intento? No podrás cambiar las respuestas después.
              </p>
              <div className="acciones">
                <button type="button" className="boton" disabled={enviando} aria-busy={enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Sí, enviar'}</button>
                <button type="button" className="boton secundario" onClick={() => setConfirmando(false)}>Seguir revisando</button>
              </div>
            </section>
          ) : (
            <button type="submit" className="boton">Enviar respuestas</button>
          )}
        </form>
      )}
      {aviso && <DialogoSalida aviso={aviso} estado={estado} pantallaCompleta={reglas.fullscreen} alCerrar={cerrarAviso} />}
    </>
  );
}
