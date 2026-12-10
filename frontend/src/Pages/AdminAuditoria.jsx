import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';

// Nombres legibles de los grupos de acciones más comunes; el resto se muestra con su código.
const GRUPOS = {
  material: 'Materiales', material_comment: 'Comentarios de materiales', user: 'Personas', course: 'Cursos', auth: 'Acceso',
  forum_post: 'Foros', safety_alert: 'Alertas', payment: 'Pagos', agent: 'Asistentes de IA', crm: 'Admisiones', enrollment: 'Matrículas',
  feature_flag: 'Flags de funciones', support_ticket: 'Soporte', audit_finding: 'Hallazgos', period: 'Periodos', group: 'Grupos',
};
const ACCIONES = {
  'material.uploaded': 'subió un material',
  'material.updated': 'editó un material',
  'material.permission_granted': 'cambió un permiso de material',
  'material.permission_revoked': 'quitó un permiso de material',
  'material.comment_policy_changed': 'cambió quién comenta un material',
  'material_comment.hidden': 'ocultó un comentario',
  'material_comment.deleted': 'borró un comentario ajeno',
  'feature_flag.changed': 'cambió una flag de funciones',
  'feature_flag.override_removed': 'quitó una excepción de flag',
  'support_ticket.opened': 'abrió una solicitud de soporte',
  'support_ticket.updated': 'gestionó una solicitud de soporte',
  'audit_finding.created': 'registró un hallazgo',
  'audit_finding.updated': 'actualizó un hallazgo',
  'user.bulk_imported': 'importó personas por CSV',
};
const grupoDe = (accion) => accion.split('.')[0];
const nombreGrupo = (grupo) => GRUPOS[grupo] || grupo;
const VACIOS = { action: '', actorId: '', resourceType: '', outcome: '', from: '', to: '' };

// Agrupa los eventos por día para la línea de tiempo.
function porDia(registros) {
  const dias = new Map();
  for (const registro of registros) {
    const dia = new Date(registro.createdAt).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!dias.has(dia)) dias.set(dia, []);
    dias.get(dia).push(registro);
  }
  return [...dias.entries()];
}

function consulta(filtros, pagina) {
  const parametros = new URLSearchParams({ page: String(pagina), limit: '25' });
  for (const [clave, valor] of Object.entries(filtros)) {
    if (!valor) continue;
    // Las fechas cubren el día completo en la hora local.
    if (clave === 'from') parametros.set(clave, new Date(`${valor}T00:00:00`).toISOString());
    else if (clave === 'to') parametros.set(clave, new Date(`${valor}T23:59:59.999`).toISOString());
    else parametros.set(clave, valor);
  }
  return `/audit-logs?${parametros}`;
}

// Bitácora de actividad (componente 33): línea de tiempo de solo lectura con filtros.
export default function AdminAuditoria() {
  const [pagina, setPagina] = useState(1);
  const [filtros, setFiltros] = useState(VACIOS);
  const opciones = useDatos('/audit-logs/filters');
  const registros = useDatos(consulta(filtros, pagina));
  const cambiar = (campo) => (valor) => { setFiltros({ ...filtros, [campo]: valor }); setPagina(1); };
  const hayFiltros = Object.values(filtros).some(Boolean);

  const grupos = [...new Set((opciones.datos?.actions || []).map(grupoDe))];
  const opcionesAccion = [
    { valor: '', texto: 'Todas' },
    ...grupos.flatMap((grupo) => [
      { valor: `${grupo}.`, texto: `${nombreGrupo(grupo)} (todas)` },
      ...(opciones.datos?.actions || []).filter((accion) => grupoDe(accion) === grupo).map((accion) => ({ valor: accion, texto: `  ${ACCIONES[accion] || accion}` })),
    ]),
  ];

  return (
    <>
      <h1>Auditoría</h1>
      <p className="tenue">Registro de solo lectura de las acciones sensibles de tu institución. Nadie puede editarlo ni borrarlo desde aquí.</p>

      <form className="filtros-bitacora" aria-label="Filtros de la bitácora" onSubmit={(evento) => evento.preventDefault()}>
        <Campo etiqueta="Acción" tipo="select" valor={filtros.action} alCambiar={cambiar('action')} opciones={opcionesAccion} />
        <Campo etiqueta="Persona" tipo="select" valor={filtros.actorId} alCambiar={cambiar('actorId')}
          opciones={[{ valor: '', texto: 'Todas' }, ...(opciones.datos?.actors || []).map((p) => ({ valor: String(p.id), texto: nombreVisible(p.displayName) }))]} />
        <Campo etiqueta="Recurso" tipo="select" valor={filtros.resourceType} alCambiar={cambiar('resourceType')}
          opciones={[{ valor: '', texto: 'Todos' }, ...(opciones.datos?.resourceTypes || []).map((tipo) => ({ valor: tipo, texto: nombreGrupo(tipo) }))]} />
        <Campo etiqueta="Resultado" tipo="select" valor={filtros.outcome} alCambiar={cambiar('outcome')}
          opciones={[{ valor: '', texto: 'Cualquiera' }, { valor: 'success', texto: 'Correcto' }, { valor: 'failure', texto: 'Fallido o rechazado' }]} />
        <Campo etiqueta="Desde" tipo="date" valor={filtros.from} alCambiar={cambiar('from')} max={filtros.to || undefined} />
        <Campo etiqueta="Hasta" tipo="date" valor={filtros.to} alCambiar={cambiar('to')} min={filtros.from || undefined} />
        {hayFiltros && <button type="button" className="boton secundario" onClick={() => { setFiltros(VACIOS); setPagina(1); }}>Quitar filtros</button>}
      </form>

      <MensajeError error={registros.error || opciones.error} />
      {registros.cargando && !registros.datos && <Cargando />}
      {registros.datos?.length === 0 && (
        <EstadoVacio titulo={hayFiltros ? 'Ningún evento coincide' : 'No hay eventos registrados'}
          detalle={hayFiltros ? 'Prueba con otros filtros o un rango de fechas más amplio.' : 'Aquí aparecerán las acciones sensibles a medida que ocurran.'} />
      )}
      {registros.datos?.length > 0 && (
        <div className="linea-tiempo" aria-busy={registros.cargando}>
          <p className="tenue pequeno" role="status">{registros.meta?.total ?? registros.datos.length} eventos</p>
          {porDia(registros.datos).map(([dia, eventos]) => (
            <section key={dia} className="linea-tiempo-dia" aria-label={dia}>
              <h2>{dia}</h2>
              <ol>
                {eventos.map((registro) => (
                  <li key={registro.id} className={`evento-bitacora ${registro.outcome === 'failure' ? 'fallido' : ''}`}>
                    <time dateTime={registro.createdAt}>{new Date(registro.createdAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</time>
                    <div>
                      <p>
                        <strong>{nombreVisible(registro.actor?.displayName, registro.actor?.email, 'Sistema')}</strong> {ACCIONES[registro.action] || <code>{registro.action}</code>}
                      </p>
                      <p className="tenue pequeno">
                        {nombreGrupo(registro.resourceType)}{registro.resourceId ? ` #${registro.resourceId}` : ''}
                        {ACCIONES[registro.action] && <> · <code>{registro.action}</code></>}
                      </p>
                    </div>
                    <span className={`insignia ${registro.outcome === 'failure' ? 'disabled' : 'active'}`}>{registro.outcome === 'failure' ? 'Fallido' : 'Correcto'}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
      <Paginacion meta={registros.meta} pagina={pagina} alCambiar={setPagina} />
    </>
  );
}
