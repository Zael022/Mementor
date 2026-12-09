import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

const ESTADO = [{ valor: 'true', texto: 'Activa' }, { valor: 'false', texto: 'Apagada' }];

// Excepción por institución: enciende o apaga la flag solo para una de ellas.
function NuevaExcepcion({ flag, instituciones, enviando, alGuardar }) {
  const disponibles = instituciones.filter((inst) => !flag.overrides.some((o) => o.institutionId === inst.id));
  const [institucion, setInstitucion] = useState('');
  const [activa, setActiva] = useState(flag.enabled ? 'false' : 'true');
  if (!disponibles.length) return null;
  return (
    <form className="fila-formulario" onSubmit={(evento) => { evento.preventDefault(); if (institucion) alGuardar({ enabled: activa === 'true', institutionId: Number(institucion) }); }}>
      <Campo etiqueta="Institución" tipo="select" valor={institucion} alCambiar={setInstitucion}
        opciones={[{ valor: '', texto: 'Elige una' }, ...disponibles.map((inst) => ({ valor: String(inst.id), texto: inst.name }))]} />
      <Campo etiqueta="Para ella" tipo="select" valor={activa} alCambiar={setActiva} opciones={ESTADO} />
      <button type="submit" className="boton secundario" disabled={enviando || !institucion}>Añadir excepción</button>
    </form>
  );
}

// Fase 4a: flags de funciones. Cada cambio queda en la bitácora con su valor anterior y el nuevo.
export default function PlataformaBanderas() {
  const flags = useDatos('/platform/flags');
  const instituciones = useDatos('/institutions?limit=100');
  const [nueva, setNueva] = useState({ key: '', description: '', enabled: 'false' });
  const [hecho, setHecho] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  const nombreInstitucion = (id) => instituciones.datos?.find((inst) => inst.id === id)?.name || `Institución ${id}`;

  async function guardar(key, cuerpo, mensaje) {
    const respuesta = await ejecutar(() => api.put(`/platform/flags/${encodeURIComponent(key)}`, cuerpo));
    if (!respuesta) return false;
    setHecho(mensaje);
    flags.recargar();
    return true;
  }

  async function crear(evento) {
    evento.preventDefault();
    const key = nueva.key.trim();
    if (await guardar(key, { enabled: nueva.enabled === 'true', description: nueva.description.trim() }, `Flag «${key}» guardada.`)) {
      setNueva({ key: '', description: '', enabled: 'false' });
    }
  }

  async function quitar(flag, override) {
    if (!(await confirmarAccion(`${nombreInstitucion(override.institutionId)} volverá al valor general de «${flag.key}». ¿Quitar la excepción?`))) return;
    if (await ejecutar(() => api.delete(`/platform/flags/${encodeURIComponent(flag.key)}/institutions/${override.institutionId}`))) {
      setHecho('Excepción quitada.');
      flags.recargar();
    }
  }

  return (
    <>
      <h1>Flags de funciones</h1>
      <p className="tenue">Encienden o apagan funciones sin desplegar. El valor general vale para todas las instituciones salvo las que tengan una excepción. Los cambios se registran en la bitácora.</p>
      <form className="tarjeta" onSubmit={crear} aria-labelledby="titulo-nueva-flag">
        <h2 id="titulo-nueva-flag">Nueva flag</h2>
        <div className="fila-formulario">
          <Campo etiqueta="Nombre" valor={nueva.key} alCambiar={(key) => setNueva({ ...nueva, key: key.toLowerCase() })} required pattern="[a-z][a-z0-9_]{2,59}"
            ayuda="Minúsculas, números y guiones bajos; por ejemplo: pomodoro." />
          <Campo etiqueta="Valor general" tipo="select" valor={nueva.enabled} alCambiar={(enabled) => setNueva({ ...nueva, enabled })} opciones={ESTADO} />
        </div>
        <Campo etiqueta="Para qué sirve" valor={nueva.description} alCambiar={(description) => setNueva({ ...nueva, description })} maxLength={300} />
        <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>Guardar flag</button>
      </form>
      <Aviso tipo="exito">{hecho}</Aviso>
      <MensajeError error={error || flags.error || instituciones.error} />
      {flags.cargando && !flags.datos && <Cargando forma="lista" />}
      {flags.datos?.length === 0 && <EstadoVacio titulo="Aún no hay flags" detalle="Crea la primera con el formulario." />}
      <ul className="lista-flags">
        {flags.datos?.map((flag) => (
          <li key={flag.key} className="tarjeta">
            <div className="flag-cabecera">
              <div>
                <h2><code>{flag.key}</code></h2>
                {flag.description && <p className="tenue">{flag.description}</p>}
              </div>
              <label className="casilla interruptor">
                <input type="checkbox" role="switch" checked={flag.enabled} disabled={enviando}
                  onChange={(evento) => guardar(flag.key, { enabled: evento.target.checked }, `«${flag.key}» ${evento.target.checked ? 'activada' : 'apagada'} para todas.`)} />
                {flag.enabled ? 'Activa en general' : 'Apagada en general'}
              </label>
            </div>
            {flag.overrides.length > 0 && (
              <ul className="excepciones" aria-label={`Excepciones de ${flag.key}`}>
                {flag.overrides.map((override) => (
                  <li key={override.id}>
                    <span>{nombreInstitucion(override.institutionId)}: <span className={`insignia ${override.enabled ? 'active' : 'disabled'}`}>{override.enabled ? 'Activa' : 'Apagada'}</span></span>
                    <button type="button" className="boton secundario" disabled={enviando} onClick={() => quitar(flag, override)}>Quitar excepción</button>
                  </li>
                ))}
              </ul>
            )}
            {instituciones.datos && <NuevaExcepcion flag={flag} instituciones={instituciones.datos} enviando={enviando}
              alGuardar={(cuerpo) => guardar(flag.key, cuerpo, `Excepción guardada para ${nombreInstitucion(cuerpo.institutionId)}.`)} />}
          </li>
        ))}
      </ul>
    </>
  );
}
