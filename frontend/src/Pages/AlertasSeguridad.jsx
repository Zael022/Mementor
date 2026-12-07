import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';

// Alertas de convivencia (Parte C). La bandeja no muestra contenido: categoría, fecha y lugar.
// La dirección abre una alerta escribiendo el motivo (queda en la bitácora); la auditoría solo lee.
const ESTADOS = { open: 'Nueva', in_review: 'En revisión', closed: 'Cerrada' };
const ORIGEN = { report: 'Reporte', automatic: 'Marca automática', moderation: 'Moderación' };

function MensajeContexto({ post, destacado }) {
  return (
    <li className={`mensaje-foro ${destacado ? 'destacado' : ''}`}>
      {destacado && <p className="pequeno"><strong>Mensaje señalado</strong>{post.author ? ` · ${nombreVisible(post.author.displayName, post.author.email)} (${post.author.email})` : ''}</p>}
      <p className="tenue pequeno">{fechaHora(post.createdAt)}{post.hidden ? ' · oculto' : ''}{post.deleted ? ' · borrado por su autor' : ''}</p>
      <p className="cuerpo-mensaje">{post.body || post.comment || '—'}</p>
    </li>
  );
}

function Contenido({ abierta }) {
  const { content: contenido, reportReason: motivo } = abierta;
  return (
    <div className="contenido-alerta">
      {motivo && <p className="pequeno">Motivo del reporte: {motivo}</p>}
      {contenido.type === 'forum_post' ? (
        <>
          <p className="tenue pequeno">Tema: {contenido.topic}. Se muestran como máximo 3 mensajes antes y 3 después, sin nombres.</p>
          <ol className="lista-mensajes">
            {contenido.before.map((post) => <MensajeContexto key={post.id} post={post} />)}
            <MensajeContexto post={contenido.flagged} destacado />
            {contenido.after.map((post) => <MensajeContexto key={post.id} post={post} />)}
          </ol>
        </>
      ) : (
        <ol className="lista-mensajes">
          <MensajeContexto post={{ ...contenido.flagged, body: [contenido.flagged.partText && `Parte: ${contenido.flagged.partText}`, contenido.flagged.comment].filter(Boolean).join(' — ') }} destacado />
        </ol>
      )}
    </div>
  );
}

function Acciones({ alerta, alCambiar }) {
  const [nota, setNota] = useState('');
  const [dias, setDias] = useState('3');
  const { enviando, error, ejecutar } = useEnvio();
  const [hecho, setHecho] = useState('');
  const accion = (clave, texto) => async () => {
    if (await ejecutar(() => api.post(`/institution/safety-alerts/${alerta.id}/actions`, { action: clave, note: nota || undefined, days: clave === 'suspend' ? Number(dias) : undefined }))) {
      setHecho(texto);
      alCambiar();
    }
  };
  return (
    <div className="acciones-alerta">
      <Campo etiqueta="Nota (se guarda en la bitácora; obligatoria para cerrar)" tipo="textarea" filas={2} valor={nota} alCambiar={setNota} maxLength={500} />
      <Campo etiqueta="Días de suspensión" tipo="number" min={1} max={30} valor={dias} alCambiar={setDias} />
      <div className="acciones">
        <button type="button" className="boton secundario" disabled={enviando} onClick={accion('hide', 'Mensaje oculto.')}>Ocultar</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={accion('restore', 'Mensaje visible de nuevo.')}>Volver a mostrar</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={accion('warn', 'Advertencia enviada.')}>Advertir</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={accion('suspend', 'Publicación suspendida.')}>Suspender publicación</button>
        <button type="button" className="boton" disabled={enviando || !nota.trim()} onClick={accion('close', 'Alerta cerrada.')}>Cerrar con nota</button>
      </div>
      {hecho && <Aviso tipo="exito">{hecho}</Aviso>}
      <MensajeError error={error} />
    </div>
  );
}

function Alerta({ alerta, gestiona, alCambiar }) {
  const [abriendo, setAbriendo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [identidad, setIdentidad] = useState(false);
  const [abierta, setAbierta] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();

  async function abrir(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post(`/institution/safety-alerts/${alerta.id}/open`, { reason: motivo, revealIdentity: identidad }));
    if (respuesta) {
      setAbierta(respuesta.data);
      setAbriendo(false);
    }
  }

  return (
    <li className={`tarjeta alerta-seguridad ${alerta.urgent ? 'urgente' : ''}`}>
      <p>
        {alerta.urgent && <span className="insignia error">Urgente</span>} <strong>{alerta.categoryName}</strong>
        <span className="tenue pequeno"> · {alerta.placeLabel} · {fechaHora(alerta.createdAt)} · {ORIGEN[alerta.source]} · {ESTADOS[alerta.status]}</span>
      </p>
      {alerta.closingNote && <p className="pequeno">Nota de cierre: {alerta.closingNote}</p>}
      {gestiona && alerta.status !== 'closed' && !abierta && !abriendo && <button type="button" className="boton secundario" onClick={() => setAbriendo(true)}>Abrir alerta</button>}
      {abriendo && (
        <form className="formulario" onSubmit={abrir}>
          <Campo etiqueta="Motivo para abrirla" tipo="textarea" filas={2} valor={motivo} alCambiar={setMotivo} required minLength={10} maxLength={500}
            ayuda="Queda en la bitácora junto con lo que veas. Verás el mensaje y el contexto mínimo." />
          {alerta.category !== 'other' && (
            <label className="casilla"><input type="checkbox" checked={identidad} onChange={(evento) => setIdentidad(evento.target.checked)} /> Necesito saber quién lo escribió</label>
          )}
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando}>Abrir</button>
            <button type="button" className="boton secundario" onClick={() => setAbriendo(false)}>Cancelar</button>
          </div>
        </form>
      )}
      <MensajeError error={error} />
      {abierta && <Contenido abierta={abierta} />}
      {abierta && alerta.status !== 'closed' && <Acciones alerta={alerta} alCambiar={alCambiar} />}
    </li>
  );
}

function Protocolo({ protocolo, gestiona, alGuardar }) {
  const [texto, setTexto] = useState(protocolo ?? '');
  const { enviando, error, ejecutar } = useEnvio();
  const [guardado, setGuardado] = useState(false);
  if (!gestiona) return <p className="pequeno">{protocolo || 'La institución no ha escrito su protocolo.'}</p>;
  return (
    <form onSubmit={async (evento) => { evento.preventDefault(); if (await ejecutar(() => api.put('/institution/safety-protocol', { protocol: texto }))) { setGuardado(true); alGuardar(); } }}>
      <Campo etiqueta="Protocolo ante alertas urgentes" tipo="textarea" filas={4} valor={texto} alCambiar={(valor) => { setTexto(valor); setGuardado(false); }} maxLength={4000}
        ayuda="Por ejemplo, el protocolo oficial del MEP: a quién avisar, en qué orden y qué recursos de ayuda ofrecer." />
      <button type="submit" className="boton secundario" disabled={enviando}>Guardar protocolo</button>
      {guardado && <Aviso tipo="exito">Protocolo guardado.</Aviso>}
      <MensajeError error={error} />
    </form>
  );
}

function Moderadores() {
  const lista = useDatos('/institution/forum-moderators');
  const [correo, setCorreo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  return (
    <section className="tarjeta" aria-labelledby="titulo-moderadores">
      <h2 id="titulo-moderadores">Moderación de los foros</h2>
      <p className="tenue pequeno">Estudiantes moderan la sala de estudiantes y docentes la de docentes. Pueden ocultar mensajes mientras revisas; no ven identidades protegidas.</p>
      <form className="fila-formulario" onSubmit={async (evento) => { evento.preventDefault(); if (await ejecutar(() => api.post('/institution/forum-moderators', { email: correo }))) { setCorreo(''); lista.recargar(); } }}>
        <Campo etiqueta="Correo de la persona" tipo="email" valor={correo} alCambiar={setCorreo} required />
        <button type="submit" className="boton secundario" disabled={enviando}>Designar</button>
      </form>
      <MensajeError error={error || lista.error} />
      {lista.datos?.moderators.length === 0 && <p className="tenue">Nadie modera todavía.</p>}
      <ul className="lista-simple">
        {lista.datos?.moderators.map((fila) => (
          <li key={fila.id}>
            {nombreVisible(fila.displayName, fila.email)} <span className="tenue pequeno">({fila.audience === 'students' ? 'sala de estudiantes' : 'sala de docentes'})</span>{' '}
            <button type="button" className="boton-texto" disabled={enviando} onClick={() => ejecutar(() => api.delete(`/institution/forum-moderators/${fila.id}`)).then(lista.recargar)}>Quitar</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AlertasSeguridad() {
  const { usuario } = useSesion();
  const gestiona = usuario.role === 'institution_admin';
  const [estado, setEstado] = useState('');
  const alertas = useDatos(`/institution/safety-alerts${estado ? `?status=${estado}` : ''}`);
  const urgentes = alertas.datos?.alerts.filter((alerta) => alerta.urgent && alerta.status !== 'closed') ?? [];

  return (
    <>
      <header className="encabezado-pagina">
        <h1>Alertas de convivencia</h1>
        <p className="tenue">
          Reportes, marcas automáticas y acciones de moderación de los foros y la retroalimentación. Aquí no se ve el contenido:
          {gestiona ? ' para verlo, abre la alerta con un motivo (queda en la bitácora).' : ' la auditoría consulta las aperturas en la bitácora.'}
        </p>
      </header>
      {urgentes.length > 0 && (
        <div className="aviso error" role="alert">
          <strong>Hay {urgentes.length} {urgentes.length === 1 ? 'alerta urgente' : 'alertas urgentes'}.</strong> Sigue el protocolo de tu institución. Si hay peligro inmediato, llama al 9-1-1.
          {alertas.datos.protocol && <p className="pequeno">{alertas.datos.protocol}</p>}
        </div>
      )}
      <Campo etiqueta="Mostrar" tipo="select" valor={estado} alCambiar={setEstado}
        opciones={[{ valor: '', texto: 'Todas' }, { valor: 'open', texto: 'Nuevas' }, { valor: 'in_review', texto: 'En revisión' }, { valor: 'closed', texto: 'Cerradas' }]} />
      <MensajeError error={alertas.error} />
      {alertas.cargando && !alertas.datos && <Cargando forma="lista" />}
      {alertas.datos?.alerts.length === 0 && <EstadoVacio titulo="No hay alertas" detalle="Cuando alguien reporte un mensaje o el filtro marque algo grave, aparecerá aquí." />}
      <ul className="lista-alertas">
        {alertas.datos?.alerts.map((alerta) => <Alerta key={alerta.id} alerta={alerta} gestiona={gestiona} alCambiar={alertas.recargar} />)}
      </ul>
      <section className="tarjeta" aria-labelledby="titulo-protocolo">
        <h2 id="titulo-protocolo">Protocolo de la institución</h2>
        {alertas.datos && <Protocolo protocolo={alertas.datos.protocol} gestiona={gestiona} alGuardar={alertas.recargar} />}
      </section>
      {gestiona && <Moderadores />}
    </>
  );
}
