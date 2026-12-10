import { useEffect, useState } from 'react';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { Aviso, MensajeError } from './Estados.jsx';
import Markdown from './Markdown.jsx';

// Parte J5b: versiones complementarias de una lección, generadas con IA SOLO a partir del material del docente.
// Fase 5b (41): guía de estudio y ejercicios con soluciones se revisan igual que las demás versiones.
export const NOMBRES_VERSION = { summary: 'Resumen', outline: 'Esquema', examples: 'Más ejemplos', glossary: 'Glosario', simpler: 'Explicación más sencilla', study_guide: 'Guía de estudio', exercises: 'Ejercicios con soluciones' };
const ESTADOS = { draft: 'Borrador (no visible)', approved: 'Aprobada (visible)', hidden: 'Oculta' };
// Las marcas [S2] se muestran como referencias legibles al párrafo de la lección.
const conReferencias = (texto) => String(texto).replace(/\s*\[S(\d{1,2})\]/g, ' (párrafo $1)');

function Citas({ citas }) {
  if (!citas.length) return null;
  return (
    <details className="citas-version">
      <summary>Fuentes en la lección</summary>
      <ul>{citas.map((cita) => <li key={cita.marker}>Párrafo {cita.paragraph}: «{cita.excerpt}{cita.excerpt.length >= 160 ? '…' : ''}»</li>)}</ul>
    </details>
  );
}

// Para quien cursa: solo las aprobadas, en el orden de sus preferencias.
export function VersionesAlumno({ leccionId }) {
  const versiones = useDatos(`/lessons/${leccionId}/adaptations`);
  const lista = versiones.datos?.adaptations ?? [];
  const [abierta, setAbierta] = useState(null);
  const actual = lista.find((item) => item.id === abierta);
  useEffect(() => { if (abierta) api.post(`/adaptations/${abierta}/view`).catch(() => {}); }, [abierta]);
  if (!lista.length) return null;
  return (
    <section className="tarjeta" aria-labelledby="titulo-versiones">
      <h2 id="titulo-versiones">Otras formas de estudiar esta lección</h2>
      <div className="acciones" role="group" aria-label="Versiones disponibles">
        {lista.map((item) => (
          <button key={item.id} type="button" className={`boton ${abierta === item.id ? '' : 'secundario'} pequeno`} aria-pressed={abierta === item.id}
            onClick={() => setAbierta(abierta === item.id ? null : item.id)}>{NOMBRES_VERSION[item.kind]}</button>
        ))}
      </div>
      {actual && (
        <article className="version-leccion">
          <p className="pildora">Generado con IA a partir del material del docente</p>
          <Markdown texto={conReferencias(actual.content)} />
          <Citas citas={actual.citations} />
        </article>
      )}
    </section>
  );
}

// Para el docente: generar, revisar, aprobar u ocultar cada versión.
export function GestionVersiones({ leccionId }) {
  const versiones = useDatos(`/lessons/${leccionId}/adaptations`);
  const [mensaje, setMensaje] = useState('');
  const [generando, setGenerando] = useState(null);
  const { error, ejecutar } = useEnvio();
  const datos = versiones.datos;
  if (!datos) return <MensajeError error={versiones.error} />;
  const porTipo = new Map(datos.adaptations.map((item) => [item.kind, item]));

  async function accion(llamada, texto, tipo = null) {
    setMensaje(''); setGenerando(tipo);
    const ok = await ejecutar(llamada);
    setGenerando(null);
    if (ok) { setMensaje(texto); versiones.recargar(); }
  }

  return (
    <section className="tarjeta" aria-labelledby="titulo-gestion-versiones">
      <h2 id="titulo-gestion-versiones">Versiones con IA</h2>
      <p className="tenue pequeno">Se generan solo con el texto de esta lección y con citas a sus párrafos. Tu material no cambia. Nadie las ve hasta que las apruebes.</p>
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      <MensajeError error={error} />
      <ul className="lista-versiones">
        {datos.kinds.map((tipo) => {
          const version = porTipo.get(tipo);
          return (
            <li key={tipo} className="version-gestion">
              <h3>{NOMBRES_VERSION[tipo]} {version && <span className="pildora">{ESTADOS[version.status]}</span>}</h3>
              {version?.stale && <Aviso tipo="error">La lección cambió desde que se generó: vuelve a generarla.</Aviso>}
              {version && (
                <>
                  <Markdown texto={conReferencias(version.content)} />
                  <Citas citas={version.citations} />
                  <p className="tenue pequeno">Vistas: {version.views}</p>
                </>
              )}
              <div className="acciones">
                <button type="button" className="boton secundario pequeno" disabled={generando !== null}
                  onClick={() => accion(() => api.post(`/lessons/${leccionId}/adaptations`, { kind: tipo }), 'Versión generada como borrador. Revísala antes de aprobarla.', tipo)}>
                  {generando === tipo ? 'Generando…' : version ? 'Volver a generar' : 'Generar'}
                </button>
                {version && version.status !== 'approved' && !version.stale && (
                  <button type="button" className="boton pequeno" onClick={() => accion(() => api.patch(`/adaptations/${version.id}`, { status: 'approved' }), 'Versión aprobada: ya la ven quienes cursan.')}>Aprobar</button>
                )}
                {version && version.status === 'approved' && (
                  <button type="button" className="boton secundario pequeno" onClick={() => accion(() => api.patch(`/adaptations/${version.id}`, { status: 'hidden' }), 'Versión oculta.')}>Ocultar</button>
                )}
                {version && <button type="button" className="enlace-tactil pequeno" onClick={() => accion(() => api.delete(`/adaptations/${version.id}`), 'Versión eliminada.')}>Eliminar</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
