import { useId, useState } from 'react';
import { anunciar } from './Anunciador.jsx';
import Campo from './Campo.jsx';
import { Cargando, MensajeError } from './Estados.jsx';
import VentanaEmergente from './VentanaEmergente.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import { nombreVisible } from '../utils/nombres.js';

// Permisos y comentarios por material (componentes 09–11). El servidor decide; aquí solo se muestra lo permitido.
export const NOMBRE_ROL = { owner: 'Dueño', editor: 'Editor', commenter: 'Comentarista', viewer: 'Lector' };
const DETALLE_ROL = {
  editor: 'Edita el título y modera comentarios. No reparte permisos.',
  commenter: 'Lee, descarga y comenta.',
  viewer: 'Lee y descarga. No comenta.',
};
const POLITICAS = [
  { valor: 'course', texto: 'Todo el curso puede comentar' },
  { valor: 'restricted', texto: 'Solo personas autorizadas' },
  { valor: 'closed', texto: 'Comentarios cerrados' },
];
const ES_PERSONAL = (rol) => ['teacher', 'institution_admin'].includes(rol);

// Ventana para el dueño (o la dirección): política de comentarios y excepciones por persona.
export function PermisosMaterial({ material, alCerrar, alCambiar }) {
  const permisos = useDatos(`/materials/${material.id}/permissions`);
  const puedeAdministrar = Boolean(permisos.datos?.canManage);
  const miembros = useDatos(puedeAdministrar ? `/materials/${material.id}/members` : null);
  const [persona, setPersona] = useState('');
  const [rol, setRol] = useState('viewer');
  const { enviando, error, ejecutar } = useEnvio();

  const elegida = miembros.datos?.find((item) => String(item.id) === String(persona));
  const opcionesRol = ['editor', 'commenter', 'viewer']
    .filter((clave) => clave !== 'editor' || !elegida || ES_PERSONAL(elegida.role))
    .map((clave) => ({ valor: clave, texto: `${NOMBRE_ROL[clave]} · ${DETALLE_ROL[clave]}` }));

  async function cambiar(accion, mensaje) {
    if (await ejecutar(accion)) {
      permisos.recargar();
      alCambiar?.();
      anunciar(mensaje);
    }
  }

  const otorgar = (userId, role) => cambiar(() => api.put(`/materials/${material.id}/permissions/${userId}`, { role }), 'Permiso guardado.');
  const revocar = (userId) => cambiar(() => api.delete(`/materials/${material.id}/permissions/${userId}`), 'Permiso quitado: vuelve al rol por defecto.');
  const politica = (commentPolicy) => cambiar(() => api.patch(`/materials/${material.id}`, { commentPolicy }), 'Política de comentarios actualizada.');

  async function agregar(evento) {
    evento.preventDefault();
    if (!persona) return;
    await otorgar(Number(persona), rol);
    setPersona('');
  }

  return (
    <VentanaEmergente titulo="Permisos del material" subtitulo={material.title} alCerrar={alCerrar} ancha>
      {permisos.cargando && !permisos.datos && <Cargando />}
      <MensajeError error={permisos.error || error} />
      {permisos.datos && (
        <div className="permisos-material">
          <p>
            <strong>Dueño:</strong> {nombreVisible(permisos.datos.owner?.displayName)}. Los docentes del curso editan y el estudiantado comenta por defecto.
            Cualquiera con acceso al curso <strong>siempre puede leer y descargar</strong>.
          </p>

          <fieldset className="permisos-politica" disabled={!puedeAdministrar || enviando}>
            <legend>Quién puede comentar</legend>
            {POLITICAS.map((opcion) => (
              <label key={opcion.valor} className="opcion-radio">
                <input type="radio" name={`politica-${material.id}`} value={opcion.valor}
                  checked={permisos.datos.commentPolicy === opcion.valor} onChange={() => politica(opcion.valor)} />
                {opcion.texto}
              </label>
            ))}
          </fieldset>

          <h3>Excepciones por persona</h3>
          {permisos.datos.permissions.length === 0 && <p className="tenue">Nadie tiene permisos distintos a los de su rol.</p>}
          {permisos.datos.permissions.length > 0 && (
            <ul className="lista-simple lista-permisos">
              {permisos.datos.permissions.map((fila) => (
                <li key={fila.userId}>
                  <span>{nombreVisible(fila.displayName)} <span className="tenue pequeno">· {ES_PERSONAL(fila.personRole) ? 'Docente' : 'Estudiante'}</span></span>
                  {puedeAdministrar ? (
                    <span className="acciones">
                      <label className="solo-lector" htmlFor={`rol-${material.id}-${fila.userId}`}>Rol de {nombreVisible(fila.displayName)}</label>
                      <select id={`rol-${material.id}-${fila.userId}`} value={fila.role} disabled={enviando} onChange={(evento) => otorgar(fila.userId, evento.target.value)}>
                        {['editor', 'commenter', 'viewer'].filter((clave) => clave !== 'editor' || ES_PERSONAL(fila.personRole))
                          .map((clave) => <option key={clave} value={clave}>{NOMBRE_ROL[clave]}</option>)}
                      </select>
                      <button type="button" className="boton secundario pequeno" disabled={enviando} onClick={() => revocar(fila.userId)}>
                        Quitar <span className="solo-lector">el permiso de {nombreVisible(fila.displayName)}</span>
                      </button>
                    </span>
                  ) : <span className="insignia">{NOMBRE_ROL[fila.role]}</span>}
                </li>
              ))}
            </ul>
          )}

          {puedeAdministrar ? (
            <form className="permisos-agregar" onSubmit={agregar}>
              <Campo etiqueta="Persona del curso" tipo="select" valor={persona} alCambiar={(valor) => { setPersona(valor); setRol('viewer'); }}
                opciones={[{ valor: '', texto: miembros.cargando ? 'Cargando…' : 'Elige una persona' },
                  ...(miembros.datos || []).map((item) => ({ valor: String(item.id), texto: `${nombreVisible(item.displayName)} · ${ES_PERSONAL(item.role) ? 'Docente' : 'Estudiante'}` }))]} />
              <Campo etiqueta="Rol en este material" tipo="select" valor={rol} alCambiar={setRol} opciones={opcionesRol} />
              <button type="submit" className="boton" disabled={!persona || enviando}>Guardar permiso</button>
            </form>
          ) : (
            <p className="aviso" role="note">Como editor puedes ver los permisos, pero solo el dueño los cambia.</p>
          )}
        </div>
      )}
    </VentanaEmergente>
  );
}

// Comentarios de un material: escribir, responder, borrar los propios y, si modera, ocultar.
export function ComentariosMaterial({ material, alCambiar }) {
  const comentarios = useDatos(`/materials/${material.id}/comments`);
  const [texto, setTexto] = useState('');
  const [respondiendo, setRespondiendo] = useState(null);
  const { enviando, error, ejecutar, limpiarError } = useEnvio();
  const idCampo = useId();
  const datos = comentarios.datos;

  async function enviar(evento) {
    evento.preventDefault();
    const cuerpo = texto.trim();
    if (!cuerpo) return;
    const respuesta = await ejecutar(() => api.post(`/materials/${material.id}/comments`, { body: cuerpo, parentId: respondiendo?.id ?? null }));
    if (!respuesta) return;
    setTexto('');
    setRespondiendo(null);
    comentarios.recargar();
    alCambiar?.();
    anunciar('Comentario publicado.');
  }

  async function accion(peticion, mensaje) {
    if (await ejecutar(peticion)) {
      comentarios.recargar();
      alCambiar?.();
      anunciar(mensaje);
    }
  }

  const raiz = (datos?.comments || []).filter((item) => !item.parentId);
  const respuestas = (padre) => (datos?.comments || []).filter((item) => item.parentId === padre);

  // Función (no componente) para no remontar la lista en cada cambio de texto.
  function pintar(item) {
    return (
      <li key={item.id} className={`comentario-material${item.hidden ? ' oculto' : ''}`}>
        <p className="comentario-cabecera">
          <strong>{nombreVisible(item.author?.displayName)}</strong>
          {item.author?.isStaff && <span className="insignia">Docente</span>}
          <span className="tenue pequeno">{fechaHora(item.createdAt)}</span>
          {item.hidden && <span className="insignia">Oculto por moderación</span>}
        </p>
        <p>{item.body ?? <em className="tenue">Comentario oculto por moderación.</em>}</p>
        <p className="acciones">
          {datos.canComment && !item.parentId && !item.hidden && (
            <button type="button" className="boton-texto" onClick={() => { setRespondiendo(item); limpiarError(); document.getElementById(idCampo)?.querySelector('textarea')?.focus(); }}>Responder</button>
          )}
          {item.canHide && <button type="button" className="boton-texto" disabled={enviando} onClick={() => accion(() => api.post(`/material-comments/${item.id}/hide`, {}), 'Comentario oculto.')}>Ocultar</button>}
          {item.canDelete && <button type="button" className="boton-texto peligro" disabled={enviando} onClick={() => accion(() => api.delete(`/material-comments/${item.id}`), 'Comentario borrado.')}>Borrar</button>}
        </p>
        {respuestas(item.id).length > 0 && <ul className="comentarios-respuestas">{respuestas(item.id).map(pintar)}</ul>}
      </li>
    );
  }

  return (
    <section className="comentarios-material" aria-label={`Comentarios de ${material.title}`}>
      {comentarios.cargando && !datos && <Cargando />}
      <MensajeError error={comentarios.error} />
      {datos && (
        <>
          {raiz.length === 0 && <p className="tenue">Todavía no hay comentarios.</p>}
          {raiz.length > 0 && <ul className="lista-comentarios-material">{raiz.map(pintar)}</ul>}
          {datos.canComment ? (
            <form onSubmit={enviar} className="comentario-nuevo">
              {respondiendo && (
                <p className="tenue pequeno">
                  Respondiendo a {nombreVisible(respondiendo.author?.displayName)}.{' '}
                  <button type="button" className="boton-texto" onClick={() => setRespondiendo(null)}>Cancelar respuesta</button>
                </p>
              )}
              <div id={idCampo}><Campo etiqueta={respondiendo ? 'Tu respuesta' : 'Tu comentario'} tipo="textarea" filas={3} maxLength={2000} valor={texto} alCambiar={setTexto} /></div>
              <button type="submit" className="boton secundario" disabled={enviando || !texto.trim()}>{enviando ? 'Publicando…' : 'Publicar'}</button>
            </form>
          ) : (
            <p className="tenue pequeno" role="note">
              {datos.commentPolicy === 'closed' ? 'Los comentarios de este material están cerrados.' : 'Puedes leer y descargar este material, pero no comentarlo.'}
            </p>
          )}
          <MensajeError error={error} />
        </>
      )}
    </section>
  );
}

// Botones bajo cada material: comentarios (plegables) y, para el dueño o editor, permisos.
export function AccionesMaterial({ material, alCambiar }) {
  const [abiertos, setAbiertos] = useState(false);
  const [permisos, setPermisos] = useState(false);
  const idPanel = useId();
  const cantidad = material.commentCount ?? 0;
  return (
    <div className="acciones-material">
      <div className="acciones">
        <button type="button" className="boton-texto" aria-expanded={abiertos} aria-controls={idPanel} onClick={() => setAbiertos(!abiertos)}>
          {abiertos ? 'Ocultar comentarios' : `Comentarios (${cantidad})`}<span className="solo-lector"> de {material.title}</span>
        </button>
        {material.canModerate && (
          <button type="button" className="boton-texto" aria-haspopup="dialog" onClick={() => setPermisos(true)}>
            Permisos<span className="solo-lector"> de {material.title}</span>
          </button>
        )}
        {material.myRole && <span className="insignia" title="Tu rol en este material">{NOMBRE_ROL[material.myRole]}</span>}
      </div>
      <div id={idPanel} hidden={!abiertos}>{abiertos && <ComentariosMaterial material={material} alCambiar={alCambiar} />}</div>
      {permisos && <PermisosMaterial material={material} alCerrar={() => setPermisos(false)} alCambiar={alCambiar} />}
    </div>
  );
}
