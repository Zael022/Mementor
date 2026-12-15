import { useEffect, useState } from 'react';
import BarraProgreso from './BarraProgreso.jsx';
import Campo from './Campo.jsx';
import { anunciar } from './Anunciador.jsx';
import { Cargando, MensajeError } from './Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { celebrarGuardado, confirmarAccion } from '../services/confirmacion.js';

const nivelVacio = () => ({ label: '', points: 0, descriptor: '' });
const criterioVacio = () => ({ name: '', description: '', levels: [{ label: 'Logrado', points: 0, descriptor: '' }, { label: 'En proceso', points: 0, descriptor: '' }] });
const sumaMaximos = (criterios) => criterios.reduce((suma, criterio) => suma + Math.max(0, ...criterio.levels.map((nivel) => Number(nivel.points) || 0)), 0);

// Tabla de una rúbrica (para quien cursa y para la vista previa del docente).
export function TablaRubrica({ criterios, titulo = 'Rúbrica' }) {
  return (
    <div className="tabla-desplazable">
      <table className="tabla-rubrica">
        <caption>{titulo}</caption>
        <thead><tr><th scope="col">Criterio</th><th scope="col">Niveles</th></tr></thead>
        <tbody>
          {criterios.map((criterio) => (
            <tr key={criterio.name}>
              <th scope="row">{criterio.name}{criterio.description && <span className="tenue pequeno"><br />{criterio.description}</span>}</th>
              <td>
                <ul className="niveles-rubrica">
                  {criterio.levels.map((nivel) => <li key={nivel.label}><strong>{nivel.label} · {nivel.points} pts</strong>{nivel.descriptor && `: ${nivel.descriptor}`}</li>)}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Lo que ve quien cursa: solo la rúbrica aprobada de una tarea publicada.
export function RubricaEstudiante({ tareaId }) {
  const rubrica = useDatos(`/assignments/${tareaId}/rubric`);
  if (!rubrica.datos?.rubric) return null;
  return (
    <section className="tarjeta" aria-label="Cómo se evalúa">
      <h2>Cómo se evalúa</h2>
      <TablaRubrica criterios={rubrica.datos.rubric.criteria} titulo={`Rúbrica · ${rubrica.datos.rubric.maxPoints} puntos`} />
    </section>
  );
}

// Fase 5b (42): el docente propone con IA o escribe la rúbrica, la ajusta para que sume el puntaje de la tarea y la aprueba.
export default function RubricaTarea({ tarea }) {
  const rubrica = useDatos(`/assignments/${tarea.id}/rubric`);
  const [criterios, setCriterios] = useState(null);
  const [deIa, setDeIa] = useState(false);
  const [aviso, setAviso] = useState(null);
  const proponer = useEnvio();
  const guardar = useEnvio();

  useEffect(() => {
    if (rubrica.datos) { setCriterios(rubrica.datos.rubric?.criteria ?? null); setDeIa(Boolean(rubrica.datos.rubric?.aiGenerated)); }
  }, [rubrica.datos]);

  if (rubrica.cargando && !rubrica.datos) return <Cargando />;
  if (rubrica.error) return <MensajeError error={rubrica.error} />;
  const guardada = rubrica.datos.rubric;
  const total = criterios ? sumaMaximos(criterios) : 0;
  const cambiarCriterio = (indice, cambios) => setCriterios((previo) => previo.map((criterio, posicion) => (posicion === indice ? { ...criterio, ...cambios } : criterio)));
  const cambiarNivel = (indice, nivelIndice, cambios) => cambiarCriterio(indice, { levels: criterios[indice].levels.map((nivel, posicion) => (posicion === nivelIndice ? { ...nivel, ...cambios } : nivel)) });

  async function pedir() {
    setAviso(null);
    const respuesta = await proponer.ejecutar(() => api.post(`/assignments/${tarea.id}/rubric/propose`));
    if (!respuesta) return;
    if (!respuesta.data.criteria) { setAviso(respuesta.data.message); return; }
    setCriterios(respuesta.data.criteria); setDeIa(true);
    anunciar('Rúbrica propuesta. Revísala y guárdala para conservarla.');
  }
  async function guardarRubrica() {
    const cuerpo = {
      aiGenerated: deIa,
      criteria: criterios.map((criterio) => ({
        name: criterio.name.trim(), description: (criterio.description ?? '').trim(),
        levels: criterio.levels.map((nivel) => ({ label: nivel.label.trim(), points: Number(nivel.points), descriptor: (nivel.descriptor ?? '').trim() })),
      })),
    };
    if (await guardar.ejecutar(() => api.put(`/assignments/${tarea.id}/rubric`, cuerpo))) { celebrarGuardado('¡Rúbrica guardada!'); rubrica.recargar(); }
  }
  async function aprobar() {
    if (await guardar.ejecutar(() => api.post(`/assignments/${tarea.id}/rubric/approve`))) { anunciar('Rúbrica aprobada: ya la ven tus estudiantes.'); rubrica.recargar(); }
  }
  async function borrar() {
    if (!await confirmarAccion('¿Borrar la rúbrica de esta tarea?')) return;
    if (await guardar.ejecutar(() => api.delete(`/assignments/${tarea.id}/rubric`))) { setCriterios(null); rubrica.recargar(); }
  }

  return (
    <div className="subpanel rubrica-editor">
      <p className="tenue">
        {guardada ? (guardada.status === 'approved' ? 'Rúbrica aprobada: la ven quienes cursan.' : 'Rúbrica en borrador: nadie más la ve hasta que la apruebes.') : 'Esta tarea no tiene rúbrica.'}
        {' '}Los puntajes máximos de los criterios deben sumar {tarea.maxPoints}. Con la rúbrica aprobada, el asistente de retroalimentación sugiere un nivel por criterio; la nota siempre la pones tú.
      </p>
      {deIa && criterios && <p><span className="chip-ia">Propuesto por IA</span></p>}
      {proponer.enviando && <BarraProgreso valor={null} etiqueta="Preparando la rúbrica" estado="La IA está leyendo las instrucciones de la tarea…" />}
      {aviso && <p className="aviso" role="status">{aviso}</p>}
      <MensajeError error={proponer.error || guardar.error} />

      {criterios && (
        <>
          <p className={total === tarea.maxPoints ? 'tenue pequeno' : 'aviso pequeno'} role="status">Suma de los máximos: {total} de {tarea.maxPoints} puntos.</p>
          <ol className="criterios-rubrica">
            {criterios.map((criterio, indice) => (
              <li key={indice} className="criterio-rubrica">
                <div className="fila-formulario">
                  <Campo etiqueta={`Criterio ${indice + 1}`} valor={criterio.name} alCambiar={(valor) => cambiarCriterio(indice, { name: valor })} required maxLength={120} />
                  <Campo etiqueta={`Descripción del criterio ${indice + 1} (opcional)`} valor={criterio.description ?? ''} alCambiar={(valor) => cambiarCriterio(indice, { description: valor })} maxLength={400} />
                </div>
                {criterio.levels.map((nivel, nivelIndice) => (
                  <div className="fila-formulario nivel-rubrica" key={nivelIndice}>
                    <Campo etiqueta={`Nivel ${nivelIndice + 1} del criterio ${indice + 1}`} valor={nivel.label} alCambiar={(valor) => cambiarNivel(indice, nivelIndice, { label: valor })} maxLength={60} />
                    <Campo etiqueta={`Puntos del nivel ${nivelIndice + 1}`} tipo="number" min={0} max={1000} valor={nivel.points} alCambiar={(valor) => cambiarNivel(indice, nivelIndice, { points: valor })} />
                    <Campo etiqueta={`Descriptor del nivel ${nivelIndice + 1}`} valor={nivel.descriptor ?? ''} alCambiar={(valor) => cambiarNivel(indice, nivelIndice, { descriptor: valor })} maxLength={400} />
                  </div>
                ))}
                <div className="acciones">
                  {criterio.levels.length < 5 && <button type="button" className="enlace-boton" onClick={() => cambiarCriterio(indice, { levels: [...criterio.levels, nivelVacio()] })}>Agregar nivel <span className="solo-lector">al criterio {indice + 1}</span></button>}
                  {criterio.levels.length > 2 && <button type="button" className="enlace-boton" onClick={() => cambiarCriterio(indice, { levels: criterio.levels.slice(0, -1) })}>Quitar el último nivel <span className="solo-lector">del criterio {indice + 1}</span></button>}
                  {criterios.length > 2 && <button type="button" className="enlace-boton peligro" onClick={() => setCriterios(criterios.filter((_, posicion) => posicion !== indice))}>Quitar criterio {indice + 1}</button>}
                </div>
              </li>
            ))}
          </ol>
          {criterios.length < 8 && <button type="button" className="enlace-boton" onClick={() => setCriterios([...criterios, criterioVacio()])}>Agregar criterio</button>}
        </>
      )}

      <div className="acciones">
        <button type="button" className="boton secundario" disabled={proponer.enviando} onClick={pedir} aria-busy={proponer.enviando}>{proponer.enviando ? 'Preparando…' : criterios ? 'Proponer otra con IA' : 'Proponer rúbrica con IA'}</button>
        {!criterios && <button type="button" className="boton secundario" onClick={() => { setCriterios([criterioVacio(), criterioVacio()]); setDeIa(false); }}>Escribir a mano</button>}
        {criterios && <button type="button" className="boton" disabled={guardar.enviando || total !== tarea.maxPoints} onClick={guardarRubrica}>Guardar rúbrica</button>}
        {guardada && guardada.status === 'draft' && <button type="button" className="boton" disabled={guardar.enviando} onClick={aprobar}>Aprobar rúbrica</button>}
        {guardada && <button type="button" className="enlace-boton peligro" onClick={borrar}>Borrar rúbrica</button>}
      </div>
    </div>
  );
}
