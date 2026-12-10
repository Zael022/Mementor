import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHoraCompleta } from '../utils/fechas.js';

export const CATEGORIAS = [
  { valor: 'access', texto: 'Acceso y cuenta' },
  { valor: 'content', texto: 'Cursos y contenido' },
  { valor: 'technical', texto: 'Falla técnica' },
  { valor: 'billing', texto: 'Pagos' },
  { valor: 'other', texto: 'Otro tema' },
];
export const PRIORIDADES = [
  { valor: 'low', texto: 'Baja' },
  { valor: 'normal', texto: 'Normal' },
  { valor: 'high', texto: 'Alta' },
];
export const ESTADOS_TICKET = [
  { valor: 'open', texto: 'Abierta' },
  { valor: 'in_progress', texto: 'En curso' },
  { valor: 'waiting', texto: 'Esperando tu respuesta' },
  { valor: 'resolved', texto: 'Resuelta' },
  { valor: 'closed', texto: 'Cerrada' },
];
const texto = (lista, valor) => lista.find((opcion) => opcion.valor === valor)?.texto || valor;
const CLASE_ESTADO = { open: 'pending', in_progress: 'processing', waiting: 'pending', resolved: 'active', closed: 'disabled' };
const fecha = (valor) => fechaHoraCompleta(valor);
// Atienden solicitudes la dirección (su institución) y la plataforma (escaladas o sin institución).
const atiendeSoporte = (rol) => rol === 'institution_admin' || rol === 'platform_admin';

function EstadoTicket({ estado }) {
  return <span className={`insignia ${CLASE_ESTADO[estado] || ''}`}>{texto(ESTADOS_TICKET, estado)}</span>;
}

// Formulario para abrir una solicitud nueva.
function NuevaSolicitud({ alCrear }) {
  const [datos, setDatos] = useState({ subject: '', body: '', category: 'technical', priority: 'normal' });
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function enviar(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post('/support/tickets', datos));
    if (respuesta) alCrear(respuesta.data.id);
  }

  return (
    <form className="tarjeta" onSubmit={enviar} aria-labelledby="titulo-nueva-solicitud">
      <h2 id="titulo-nueva-solicitud">Nueva solicitud</h2>
      <div className="fila-formulario">
        <Campo etiqueta="Tema" tipo="select" valor={datos.category} alCambiar={cambiar('category')} opciones={CATEGORIAS} />
        <Campo etiqueta="Prioridad" tipo="select" valor={datos.priority} alCambiar={cambiar('priority')} opciones={PRIORIDADES} />
      </div>
      <Campo etiqueta="Asunto" valor={datos.subject} alCambiar={cambiar('subject')} required minLength={4} maxLength={160} />
      <Campo etiqueta="Describe lo que pasa" tipo="textarea" valor={datos.body} alCambiar={cambiar('body')} required minLength={10} maxLength={5000}
        ayuda="No escribas contraseñas ni datos de pago: el equipo de soporte nunca te los pedirá." />
      <MensajeError error={error} />
      <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Enviando…' : 'Enviar solicitud'}</button>
    </form>
  );
}

// Lista de solicitudes: las propias o la bandeja de quien atiende.
function ListaSolicitudes() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const atiende = atiendeSoporte(usuario.role);
  const [vista, setVista] = useState(atiende ? 'queue' : 'mine');
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [abriendo, setAbriendo] = useState(false);
  const lista = useDatos(`/support/tickets?view=${vista}&page=${pagina}&limit=20${estado ? `&status=${estado}` : ''}`);

  return (
    <>
      <h1>Soporte</h1>
      <p className="tenue">Cuéntanos qué necesitas y sigue la respuesta aquí. {atiende ? 'En la bandeja ves las solicitudes que te toca atender.' : 'Las respuestas aparecen en esta página; vuelve a revisarla.'}</p>
      {abriendo ? <NuevaSolicitud alCrear={(id) => navegar(`/soporte/${id}`)} /> : (
        <button type="button" className="boton" onClick={() => setAbriendo(true)}>Nueva solicitud</button>
      )}
      <div className="fila-formulario soporte-filtros">
        {atiende && (
          <Campo etiqueta="Ver" tipo="select" valor={vista} alCambiar={(valor) => { setVista(valor); setPagina(1); }}
            opciones={[{ valor: 'queue', texto: 'Bandeja por atender' }, { valor: 'mine', texto: 'Mis solicitudes' }]} />
        )}
        <Campo etiqueta="Estado" tipo="select" valor={estado} alCambiar={(valor) => { setEstado(valor); setPagina(1); }}
          opciones={[{ valor: '', texto: 'Todos' }, ...ESTADOS_TICKET]} />
      </div>
      <MensajeError error={lista.error} />
      {lista.cargando && !lista.datos && <Cargando forma="lista" />}
      {lista.datos?.length === 0 && (
        <EstadoVacio titulo={vista === 'queue' ? 'No hay solicitudes por atender' : 'Aún no tienes solicitudes'}
          detalle={vista === 'queue' ? 'Cuando alguien escriba, la solicitud aparecerá aquí.' : 'Si algo no funciona, abre una solicitud nueva.'} />
      )}
      {lista.datos?.length > 0 && (
        <ul className="lista-soporte">
          {lista.datos.map((ticket) => (
            <li key={ticket.id} className="tarjeta">
              <Link to={`/soporte/${ticket.id}`} className="soporte-enlace">
                <strong>{ticket.subject}</strong>
                <span className="tenue pequeno">
                  #{ticket.id} · {texto(CATEGORIAS, ticket.category)} · prioridad {texto(PRIORIDADES, ticket.priority).toLowerCase()}
                  {vista === 'queue' && ticket.requester && ` · ${ticket.requester.displayName}`}
                  {vista === 'queue' && ticket.institution && ` · ${ticket.institution.name}`}
                  {' · '}{fecha(ticket.updatedAt)}
                </span>
              </Link>
              <span className="soporte-etiquetas">
                {ticket.escalated && <span className="insignia processing">Escalada</span>}
                <EstadoTicket estado={ticket.status} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Paginacion meta={lista.meta} pagina={pagina} alCambiar={setPagina} />
    </>
  );
}

// Controles de quien atiende: estado, prioridad, responsable y escalado.
function GestionTicket({ ticket, alCambiar }) {
  const { usuario } = useSesion();
  const responsables = useDatos(`/support/tickets/${ticket.id}/assignees`);
  const { enviando, error, ejecutar } = useEnvio();

  async function guardar(cambios) {
    if (await ejecutar(() => api.patch(`/support/tickets/${ticket.id}`, cambios))) alCambiar();
  }

  const opcionesResponsable = [{ valor: '', texto: 'Sin asignar' }, ...(responsables.datos || []).map((p) => ({ valor: String(p.id), texto: p.displayName }))];
  return (
    <section className="tarjeta" aria-labelledby="titulo-gestion">
      <h2 id="titulo-gestion">Gestión</h2>
      <div className="fila-formulario">
        <Campo etiqueta="Estado" tipo="select" valor={ticket.status} disabled={enviando} alCambiar={(status) => guardar({ status })} opciones={ESTADOS_TICKET} />
        <Campo etiqueta="Prioridad" tipo="select" valor={ticket.priority} disabled={enviando} alCambiar={(priority) => guardar({ priority })} opciones={PRIORIDADES} />
        <Campo etiqueta="Responsable" tipo="select" valor={ticket.assignee ? String(ticket.assignee.id) : ''} disabled={enviando || responsables.cargando}
          alCambiar={(valor) => guardar({ assigneeId: valor ? Number(valor) : null })} opciones={opcionesResponsable} />
      </div>
      {/* La dirección escala a la plataforma; la plataforma puede devolverla. */}
      {usuario.role === 'institution_admin' && !ticket.escalated && (
        <button type="button" className="boton secundario" disabled={enviando} onClick={() => guardar({ escalated: true })}>Escalar a la plataforma</button>
      )}
      {usuario.role === 'platform_admin' && ticket.escalated && ticket.institution && (
        <button type="button" className="boton secundario" disabled={enviando} onClick={() => guardar({ escalated: false })}>Devolver a la institución</button>
      )}
      <MensajeError error={error || responsables.error} />
    </section>
  );
}

// Detalle de una solicitud con su conversación.
function DetalleSolicitud({ id }) {
  const ticket = useDatos(`/support/tickets/${id}`);
  const [respuesta, setRespuesta] = useState('');
  const [interna, setInterna] = useState(false);
  const [enviada, setEnviada] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if (ticket.cargando && !ticket.datos) return <Cargando />;
  if (ticket.error) return <><p><Link to="/soporte">Volver a soporte</Link></p><MensajeError error={ticket.error} /></>;
  const datos = ticket.datos;

  async function responder(evento) {
    evento.preventDefault();
    const hecho = await ejecutar(() => api.post(`/support/tickets/${id}/messages`, { body: respuesta, ...(datos.canHandle ? { internal: interna } : {}) }));
    if (!hecho) return;
    setRespuesta('');
    setEnviada(interna ? 'Nota interna guardada.' : 'Respuesta enviada.');
    setInterna(false);
    ticket.recargar();
  }

  const cerrada = datos.status === 'closed';
  return (
    <>
      <p><Link to="/soporte">Volver a soporte</Link></p>
      <h1>{datos.subject}</h1>
      <p className="tenue">
        #{datos.id} · {texto(CATEGORIAS, datos.category)} · prioridad {texto(PRIORIDADES, datos.priority).toLowerCase()} · <EstadoTicket estado={datos.status} />
        {datos.escalated && <> <span className="insignia processing">Escalada</span></>}
        {datos.assignee && <> · responsable: {datos.assignee.displayName}</>}
      </p>
      {datos.canHandle && <GestionTicket ticket={datos} alCambiar={ticket.recargar} />}
      <ol className="conversacion-soporte" aria-label="Conversación">
        {datos.messages.map((mensaje) => (
          <li key={mensaje.id} className={`tarjeta${mensaje.internal ? ' nota-interna' : ''}`}>
            <p className="tenue pequeno">
              <strong>{mensaje.author?.displayName || 'Sistema'}</strong> · {fecha(mensaje.createdAt)}
              {mensaje.internal && <> · <span className="insignia draft">Nota interna</span></>}
            </p>
            <p className="texto-mensaje">{mensaje.body}</p>
          </li>
        ))}
      </ol>
      <Aviso tipo="exito">{enviada}</Aviso>
      {cerrada ? <p className="tenue">Esta solicitud está cerrada. Si el problema sigue, abre una nueva.</p> : (
        <form className="tarjeta" onSubmit={responder}>
          <Campo etiqueta={interna ? 'Nota interna' : 'Tu respuesta'} tipo="textarea" valor={respuesta} alCambiar={setRespuesta} required maxLength={5000} />
          {datos.canHandle && (
            <label className="casilla">
              <input type="checkbox" checked={interna} onChange={(evento) => setInterna(evento.target.checked)} /> Nota interna (no la ve quien pidió ayuda)
            </label>
          )}
          <MensajeError error={error} />
          <button type="submit" className="boton" disabled={enviando || !respuesta.trim()} aria-busy={enviando}>{enviando ? 'Enviando…' : interna ? 'Guardar nota' : 'Responder'}</button>
        </form>
      )}
    </>
  );
}

// Fase 4a: soporte para todos los roles; la bandeja solo para quien atiende.
export default function Soporte() {
  const { id } = useParams();
  return id ? <DetalleSolicitud key={id} id={id} /> : <ListaSolicitudes />;
}
