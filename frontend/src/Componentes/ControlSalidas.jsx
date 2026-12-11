import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import Campo from './Campo.jsx';
import { Aviso, MensajeError } from './Estados.jsx';

// Control de salida de pestaña de una evaluación (Parte H): configuración del docente, excepciones y revisión.

const MODOS = [
  ['off', 'Desactivado'],
  ['log', 'Solo registrar (sin consecuencias)'],
  ['penalize', 'Advertir y penalizar'],
  ['penalize_finish', 'Advertir, penalizar y finalizar'],
];
export const ESCALAS = {
  suave: [{ type: 'warning' }, { type: 'warning' }, { type: 'penalty', pct: 10 }, { type: 'finish' }],
  media: [{ type: 'warning' }, { type: 'penalty', pct: 5 }, { type: 'penalty', pct: 10 }, { type: 'finish' }],
  estricta: [{ type: 'warning' }, { type: 'finish' }],
};
const NOMBRE_ESCALA = { suave: 'Suave: advertencia, advertencia, −10 %, finaliza', media: 'Media: advertencia, −5 %, −10 %, finaliza', estricta: 'Estricta: advertencia y finaliza' };
const escalaActual = (escala) => Object.keys(ESCALAS).find((clave) => JSON.stringify(ESCALAS[clave]) === JSON.stringify(escala)) ?? 'media';

const TIPO = { hidden: 'Pestaña oculta', blur: 'Otra ventana', fullscreen: 'Salió de pantalla completa', gap: 'Página cerrada o recargada', offline: 'Sin conexión' };
const MOTIVO = { tolerance: 'menos que la tolerancia', exempt: 'estudiante exento', offline: 'sin conexión' };
const CONSECUENCIA = { none: 'registrada', warning: 'advertencia', penalty: 'penalización', finish: 'finalizó el examen' };

export function Configuracion({ evaluacion, alGuardar }) {
  const reglas = evaluacion.exitControl ?? { mode: 'off' };
  const [modo, setModo] = useState(reglas.mode);
  const [tolerancia, setTolerancia] = useState(String(reglas.toleranceSeconds ?? 3));
  const [escala, setEscala] = useState(escalaActual(reglas.scale));
  const [pantalla, setPantalla] = useState(Boolean(reglas.fullscreen));
  const [tope, setTope] = useState(String(reglas.penaltyCapPct ?? 50));
  const [guardado, setGuardado] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();

  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = { mode: modo, toleranceSeconds: Number(tolerancia), scale: ESCALAS[escala], fullscreen: pantalla, penaltyCapPct: Number(tope) };
    if (await ejecutar(() => api.put(`/assessments/${evaluacion.id}/exit-control`, cuerpo))) { setGuardado(true); alGuardar(); }
  }

  return (
    <form className="formulario control-salidas" onSubmit={guardar}>
      <p className="tenue pequeno">Disuade, pero no prueba que alguien hizo trampa: puede usar otro dispositivo y una salida puede tener una causa legítima. Las reglas se muestran al estudiante y debe aceptarlas antes de empezar. Sin cámara ni capturas.</p>
      <Campo etiqueta="Modo" tipo="select" valor={modo} alCambiar={(valor) => { setModo(valor); setGuardado(false); }} opciones={MODOS.map(([valor, texto]) => ({ valor, texto }))} />
      {modo !== 'off' && (
        <>
          {modo !== 'log' && <Campo etiqueta="Escala" tipo="select" valor={escala} alCambiar={setEscala} opciones={Object.keys(ESCALAS).map((clave) => ({ valor: clave, texto: NOMBRE_ESCALA[clave] }))}
            ayuda={modo === 'penalize' ? 'En este modo el paso «finaliza» solo advierte.' : 'Al llegar a «finaliza», el examen se entrega con lo respondido.'} />}
          <div className="fila-formulario">
            <Campo etiqueta="Tolerancia (segundos)" tipo="number" min={1} max={60} valor={tolerancia} alCambiar={setTolerancia} ayuda="Salidas más cortas no cuentan." />
            {modo !== 'log' && <Campo etiqueta="Tope de penalización (%)" tipo="number" min={0} max={100} valor={tope} alCambiar={setTope} ayuda="Nunca se descuenta más que esto." />}
          </div>
          <label className="casilla"><input type="checkbox" checked={pantalla} onChange={(evento) => setPantalla(evento.target.checked)} /> Pedir pantalla completa (salir de ella cuenta como salida; en celulares puede fallar)</label>
        </>
      )}
      <button type="submit" className="boton secundario" disabled={enviando}>Guardar control de salidas</button>
      {guardado && <Aviso tipo="exito">Control de salidas guardado.</Aviso>}
      <MensajeError error={error} />
    </form>
  );
}

export function Excepciones({ evaluacion }) {
  const lista = useDatos(`/assessments/${evaluacion.id}/exit-exemptions`);
  const personas = useDatos(`/courses/${evaluacion.courseId}/enrollments`);
  const [estudiante, setEstudiante] = useState('');
  const [tipo, setTipo] = useState('exempt');
  const [segundos, setSegundos] = useState('15');
  const [nota, setNota] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  const activos = (personas.datos ?? []).filter((fila) => fila.status === 'active');
  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = { kind: tipo, toleranceSeconds: tipo === 'extra_tolerance' ? Number(segundos) : null, note: nota || undefined };
    if (await ejecutar(() => api.put(`/assessments/${evaluacion.id}/exit-exemptions/${estudiante}`, cuerpo))) { setNota(''); lista.recargar(); }
  }
  return (
    <div className="excepciones-salida">
      <h4>Excepciones por estudiante</h4>
      <p className="tenue pequeno">Por ejemplo, para quien usa tecnologías de apoyo que cambian el foco.</p>
      <ul className="lista-simple">
        {lista.datos?.map((fila) => (
          <li key={fila.studentId}>
            {nombreVisible(fila.displayName, fila.email)} · {fila.kind === 'exempt' ? 'exento' : `tolerancia de ${fila.toleranceSeconds} s`}{fila.note ? ` · ${fila.note}` : ''}{' '}
            <button type="button" className="boton-texto" disabled={enviando} onClick={() => ejecutar(() => api.delete(`/assessments/${evaluacion.id}/exit-exemptions/${fila.studentId}`)).then(lista.recargar)}>Quitar</button>
          </li>
        ))}
      </ul>
      <form className="fila-formulario" onSubmit={guardar}>
        <Campo etiqueta="Estudiante" tipo="select" valor={estudiante} alCambiar={setEstudiante} required
          opciones={[{ valor: '', texto: 'Elige a alguien' }, ...activos.map((fila) => ({ valor: String(fila.student.id), texto: nombreVisible(fila.student.displayName, fila.student.email) }))]} />
        <Campo etiqueta="Excepción" tipo="select" valor={tipo} alCambiar={setTipo} opciones={[{ valor: 'exempt', texto: 'Exento' }, { valor: 'extra_tolerance', texto: 'Más tolerancia' }]} />
        {tipo === 'extra_tolerance' && <Campo etiqueta="Segundos" tipo="number" min={1} max={300} valor={segundos} alCambiar={setSegundos} />}
        <Campo etiqueta="Nota (opcional)" valor={nota} alCambiar={setNota} maxLength={300} />
        <button type="submit" className="boton secundario" disabled={enviando || !estudiante}>Agregar excepción</button>
      </form>
      <MensajeError error={error || lista.error} />
    </div>
  );
}

// Acción del docente que siempre pide un motivo (queda en la bitácora).
function ConMotivo({ etiqueta, confirmar, conMinutos = false, alEnviar }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [minutos, setMinutos] = useState('20');
  const { enviando, error, ejecutar } = useEnvio();
  if (!abierto) return <button type="button" className="boton-texto" onClick={() => setAbierto(true)}>{etiqueta}</button>;
  return (
    <form className="formulario" onSubmit={async (evento) => { evento.preventDefault(); if (await ejecutar(() => alEnviar({ reason: motivo, ...(conMinutos ? { minutes: Number(minutos) } : {}) }))) setAbierto(false); }}>
      <Campo etiqueta="Motivo" valor={motivo} alCambiar={setMotivo} required minLength={5} maxLength={500} />
      {conMinutos && <Campo etiqueta="Minutos para terminar" tipo="number" min={5} max={240} valor={minutos} alCambiar={setMinutos} />}
      <div className="acciones">
        <button type="submit" className="boton secundario" disabled={enviando}>{confirmar}</button>
        <button type="button" className="boton-texto" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
      <MensajeError error={error} />
    </form>
  );
}

export function ListaSalidas({ salidas, alAnular }) {
  if (!salidas.length) return <p className="tenue pequeno">Sin salidas.</p>;
  return (
    <ul className="salidas-intento">
      {salidas.map((salida) => (
        <li key={salida.id} className={salida.voided ? 'anulada' : ''}>
          {fechaHora(salida.startedAt)} · {TIPO[salida.kind]} · {salida.durationSeconds} s · {salida.counted ? CONSECUENCIA[salida.consequence] : `no contó (${MOTIVO[salida.notCountedReason]})`}
          {salida.consequence === 'penalty' && ` −${salida.penaltyPct} %`}
          {salida.voided && <span className="pequeno"> · anulada: {salida.voidReason}</span>}
          {alAnular && !salida.voided && salida.consequence === 'penalty' && <ConMotivo etiqueta="Anular penalización" confirmar="Anular" alEnviar={(cuerpo) => alAnular(salida.id, cuerpo)} />}
        </li>
      ))}
    </ul>
  );
}

export function RevisionSalidas({ evaluacion }) {
  const reporte = useDatos(`/assessments/${evaluacion.id}/exit-report`);
  if (reporte.error) return <MensajeError error={reporte.error} />;
  if (!reporte.datos) return null;
  const conSalidas = reporte.datos.attempts.filter((fila) => fila.exits.length || fila.connectionGaps.length);
  return (
    <section className="revision-salidas" aria-label="Revisión de salidas de pestaña">
      <p className="tenue pequeno">{reporte.datos.note}</p>
      {conSalidas.length === 0 && <p className="tenue">Nadie salió de la pestaña en esta evaluación.</p>}
      {conSalidas.map((fila) => (
        <article key={fila.attemptId} className="tarjeta">
          <h4>{nombreVisible(fila.displayName, fila.email)} <span className="tenue pequeno">intento {fila.attemptId}</span></h4>
          <p className="pequeno">
            {fila.scorePct != null ? `Nota de las respuestas ${fila.scorePct} % · penalización −${fila.penaltyPct} % · nota final ${fila.finalScorePct} %` : 'Intento en curso'}
            {fila.finishedByExits && ' · Finalizado por salidas de pestaña'}
            {fila.confirmedAt && ' · revisión confirmada'}
          </p>
          {fila.justification && <p className="pequeno">Justificación del estudiante: «{fila.justification}»</p>}
          <ListaSalidas salidas={fila.exits} alAnular={(exitId, cuerpo) => api.post(`/attempt-exits/${exitId}/void`, cuerpo).then((r) => { reporte.recargar(); return r; })} />
          {fila.connectionGaps.length > 0 && <p className="pequeno">Pérdidas de conexión (no penalizan): {fila.connectionGaps.map((salida) => `${salida.durationSeconds} s`).join(', ')}</p>}
          <div className="acciones">
            {fila.finishedByExits && <ConMotivo etiqueta="Anular finalización y reabrir" confirmar="Reabrir" conMinutos alEnviar={(cuerpo) => api.post(`/attempts/${fila.attemptId}/reopen`, cuerpo).then((r) => { reporte.recargar(); return r; })} />}
            {!fila.confirmedAt && fila.status === 'submitted' && <ConMotivo etiqueta="Confirmar revisión" confirmar="Confirmar" alEnviar={(cuerpo) => api.post(`/attempts/${fila.attemptId}/exits/confirm`, cuerpo).then((r) => { reporte.recargar(); return r; })} />}
          </div>
        </article>
      ))}
    </section>
  );
}
