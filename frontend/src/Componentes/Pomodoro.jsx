import { useCallback, useEffect, useRef, useState } from 'react';
import Campo from './Campo.jsx';
import { anunciar } from './Anunciador.jsx';
import { MensajeError } from './Estados.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

const ENFOQUE = [15, 25, 45, 50].map((m) => ({ valor: String(m), texto: `${m} minutos` }));
const DESCANSO = [5, 10, 15].map((m) => ({ valor: String(m), texto: `${m} minutos` }));
const RADIO = 54;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;
const reloj = (segundos) => `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;

// Temporizador de enfoque (componente 49). El tiempo se calcula con la hora real, no contando ticks,
// así no se atrasa si el navegador frena la pestaña. El servidor guarda solo los bloques de enfoque.
export default function Pomodoro({ abierta, cursos = [], alCambiar }) {
  const [ajustes, setAjustes] = useState({ enfoque: '25', descanso: '5', courseId: '', label: '' });
  const [fase, setFase] = useState('reposo'); // reposo | enfoque | descanso
  const [sesion, setSesion] = useState(null);
  const [total, setTotal] = useState(25 * 60);
  const [restante, setRestante] = useState(25 * 60);
  const [pausado, setPausado] = useState(false);
  const fin = useRef(null);
  const { enviando, error, ejecutar } = useEnvio();

  // Retoma un bloque que quedó abierto (por ejemplo, al recargar la página).
  useEffect(() => {
    if (!abierta || fase !== 'reposo') return;
    const transcurrido = Math.floor((Date.now() - new Date(abierta.startedAt).getTime()) / 1000);
    const segundos = Math.max(0, abierta.plannedMinutes * 60 - transcurrido);
    setSesion(abierta);
    setTotal(abierta.plannedMinutes * 60);
    setRestante(segundos);
    fin.current = Date.now() + segundos * 1000;
    setPausado(false);
    setFase('enfoque');
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps

  const terminarEnfoque = useCallback(async (completo) => {
    const actual = sesion;
    const segundos = total - restante;
    setFase('reposo');
    setPausado(false);
    if (!actual) return;
    const respuesta = await ejecutar(() => api.post(`/me/focus/sessions/${actual.id}/finish`, { focusSeconds: completo ? total : segundos, completed: completo }));
    setSesion(null);
    alCambiar?.();
    if (respuesta && completo) {
      const descanso = Number(ajustes.descanso) * 60;
      anunciar(`Bloque de enfoque terminado. Empieza un descanso de ${ajustes.descanso} minutos.`);
      setTotal(descanso);
      setRestante(descanso);
      fin.current = Date.now() + descanso * 1000;
      setFase('descanso');
    } else if (respuesta) {
      anunciar(`Bloque detenido: se guardaron ${Math.round(respuesta.data.focusMinutes)} minutos.`);
    }
  }, [sesion, total, restante, ajustes.descanso, ejecutar, alCambiar]);

  // Un solo intervalo mientras corre; se detiene en pausa o en reposo.
  useEffect(() => {
    if (fase === 'reposo' || pausado) return undefined;
    const tic = () => {
      const segundos = Math.max(0, Math.round((fin.current - Date.now()) / 1000));
      setRestante(segundos);
    };
    tic();
    const intervalo = setInterval(tic, 500);
    return () => clearInterval(intervalo);
  }, [fase, pausado]);

  useEffect(() => {
    if (restante > 0 || pausado) return;
    if (fase === 'enfoque') terminarEnfoque(true);
    if (fase === 'descanso') { setFase('reposo'); anunciar('Descanso terminado. Cuando quieras, empieza otro bloque.'); }
  }, [restante, fase, pausado, terminarEnfoque]);

  async function empezar(evento) {
    evento.preventDefault();
    const minutos = Number(ajustes.enfoque);
    const respuesta = await ejecutar(() => api.post('/me/focus/sessions', {
      plannedMinutes: minutos, courseId: ajustes.courseId ? Number(ajustes.courseId) : null, label: ajustes.label.trim() || null,
    }));
    if (!respuesta) return;
    setSesion(respuesta.data);
    setTotal(minutos * 60);
    setRestante(minutos * 60);
    fin.current = Date.now() + minutos * 60000;
    setPausado(false);
    setFase('enfoque');
    anunciar(`Bloque de ${minutos} minutos en marcha.`);
    alCambiar?.();
  }

  function alternarPausa() {
    if (pausado) fin.current = Date.now() + restante * 1000;
    setPausado(!pausado);
    anunciar(pausado ? 'Temporizador reanudado.' : 'Temporizador en pausa.');
  }

  const avance = total ? (total - restante) / total : 0;
  const titulo = fase === 'enfoque' ? 'Enfoque' : fase === 'descanso' ? 'Descanso' : 'Listo para empezar';
  return (
    <section className={`tarjeta pomodoro fase-${fase}`} aria-labelledby="titulo-pomodoro">
      <h2 id="titulo-pomodoro">Temporizador de enfoque</h2>
      <div className="pomodoro-cuerpo">
        <div className="pomodoro-reloj">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={RADIO} className="pomodoro-pista" />
            <circle cx="60" cy="60" r={RADIO} className="pomodoro-avance" strokeDasharray={CIRCUNFERENCIA} strokeDashoffset={CIRCUNFERENCIA * (1 - avance)} />
          </svg>
          <div className="pomodoro-texto">
            <span className="pomodoro-fase">{titulo}</span>
            <strong role="timer" aria-label={`${titulo}: quedan ${reloj(fase === 'reposo' ? Number(ajustes.enfoque) * 60 : restante)}`}>
              {reloj(fase === 'reposo' ? Number(ajustes.enfoque) * 60 : restante)}
            </strong>
            {pausado && <span className="pomodoro-fase">En pausa</span>}
          </div>
        </div>
        {fase === 'reposo' ? (
          <form className="pomodoro-ajustes" onSubmit={empezar}>
            <div className="fila-formulario">
              <Campo etiqueta="Enfoque" tipo="select" valor={ajustes.enfoque} alCambiar={(enfoque) => setAjustes({ ...ajustes, enfoque })} opciones={ENFOQUE} />
              <Campo etiqueta="Descanso" tipo="select" valor={ajustes.descanso} alCambiar={(descanso) => setAjustes({ ...ajustes, descanso })} opciones={DESCANSO} />
            </div>
            {cursos.length > 0 && (
              <Campo etiqueta="Curso (opcional)" tipo="select" valor={ajustes.courseId} alCambiar={(courseId) => setAjustes({ ...ajustes, courseId })}
                opciones={[{ valor: '', texto: 'Sin curso' }, ...cursos.map((c) => ({ valor: String(c.id), texto: c.title }))]} />
            )}
            <Campo etiqueta="En qué vas a trabajar (opcional)" valor={ajustes.label} alCambiar={(label) => setAjustes({ ...ajustes, label })} maxLength={120} />
            <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>Empezar enfoque</button>
          </form>
        ) : (
          <div className="pomodoro-controles">
            {sesion?.label && fase === 'enfoque' && <p className="tenue">{sesion.label}</p>}
            <div className="acciones">
              <button type="button" className="boton" onClick={alternarPausa}>{pausado ? 'Reanudar' : 'Pausar'}</button>
              {fase === 'enfoque'
                ? <button type="button" className="boton secundario" disabled={enviando} onClick={() => terminarEnfoque(false)}>Terminar ahora</button>
                : <button type="button" className="boton secundario" onClick={() => { setFase('reposo'); anunciar('Descanso omitido.'); }}>Saltar descanso</button>}
            </div>
            <p className="tenue pequeno">Solo tú ves estos bloques. Si terminas antes, se guarda el tiempo que estuviste concentrado.</p>
          </div>
        )}
      </div>
      <MensajeError error={error} />
    </section>
  );
}
