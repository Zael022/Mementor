import { nombreVisible } from '../utils/nombres.js';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import CasillaAviso from '../Componentes/CasillaAviso.jsx';
import { CuentaRegresiva } from '../Componentes/ClasesEnVivo.jsx';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, Insignia, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { aIso, fechaHora } from '../utils/fechas.js';
import { MODALIDADES } from '../utils/mapas.js';
import UbicacionClase from '../Componentes/UbicacionClase.jsx';
import { celebrarGuardado } from '../services/confirmacion.js';
import ChatClase from '../Componentes/ChatClase.jsx';
import EnlaceInvitados from '../Componentes/EnlaceInvitados.jsx';

const VACIO = { title: '', description: '', startsAt: '', durationMinutes: 60, meetingUrl: '', modality: 'virtual', classroomId: '', videoProvider: 'external' };

// Aulas de todas las sedes como opciones legibles («Aula 204 · Edificio B · Sede Central»).
function opcionesDeAulas(sedes) {
  return (sedes ?? []).flatMap((sede) => sede.classrooms.map((aula) => {
    const edificio = sede.buildings.find((item) => item.id === aula.buildingId);
    return { valor: String(aula.id), texto: [aula.name, edificio?.name, sede.name].filter(Boolean).join(' · ') };
  }));
}

// Cambia el aula o la modalidad de una clase próxima; por defecto avisa a los estudiantes (Partes E y F).
function CambiarLugar({ sesion, aulas, alGuardar }) {
  const [modalidad, setModalidad] = useState(sesion.modality);
  const [aula, setAula] = useState(String(sesion.classroomId ?? ''));
  const [enlace, setEnlace] = useState('');
  const [avisar, setAvisar] = useState(true);
  const { enviando, error, ejecutar } = useEnvio();
  async function guardar(evento) {
    evento.preventDefault();
    const cambios = { modality: modalidad, classroomId: modalidad === 'virtual' ? null : Number(aula), notify: avisar };
    if (modalidad !== 'in_person' && enlace) cambios.meetingUrl = enlace;
    if (await ejecutar(() => api.patch(`/sessions/${sesion.id}`, cambios))) { celebrarGuardado('¡Clase actualizada!'); alGuardar(); }
  }
  return (
    <form className="formulario" onSubmit={guardar}>
      <Campo etiqueta="Modalidad" tipo="select" valor={modalidad} alCambiar={setModalidad} opciones={Object.entries(MODALIDADES).map(([valor, texto]) => ({ valor, texto }))} />
      {modalidad !== 'virtual' && <Campo etiqueta="Aula" tipo="select" valor={aula} alCambiar={setAula} required opciones={[{ valor: '', texto: 'Elige un aula' }, ...aulas]} />}
      {modalidad !== 'in_person' && sesion.modality === 'in_person' && <Campo etiqueta="Enlace de la reunión" tipo="url" valor={enlace} alCambiar={setEnlace} required placeholder="https://" />}
      <CasillaAviso activo={avisar} alCambiar={setAvisar} />
      <button type="submit" className="boton secundario" disabled={enviando}>Guardar lugar</button>
      <MensajeError error={error} />
    </form>
  );
}

// Cambia la fecha y hora de una clase; por defecto avisa a los estudiantes por correo (Parte F).
function Reprogramar({ sesion, alGuardar }) {
  const [fecha, setFecha] = useState('');
  const [avisar, setAvisar] = useState(true);
  const { enviando, error, ejecutar } = useEnvio();
  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.patch(`/sessions/${sesion.id}`, { startsAt: aIso(fecha), notify: avisar }))) { setFecha(''); celebrarGuardado('¡Clase reprogramada!'); alGuardar(); }
  }
  return (
    <form className="fila-formulario" onSubmit={guardar}>
      <Campo etiqueta="Nueva fecha y hora" tipo="datetime-local" valor={fecha} alCambiar={setFecha} required />
      <CasillaAviso activo={avisar} alCambiar={setAvisar} />
      <button type="submit" className="boton secundario" disabled={enviando || !fecha}>Reprogramar</button>
      <MensajeError error={error} />
    </form>
  );
}

// Lista de asistencia de una clase.
function Asistencia({ sesionId }) {
  const asistencia = useDatos(`/sessions/${sesionId}/attendance`);
  if (asistencia.cargando) return <Cargando />;
  if (asistencia.error) return <MensajeError error={asistencia.error} />;
  const { students: estudiantes, guests: invitados = [] } = asistencia.datos;
  async function sacar(invitado) {
    if (await api.delete(`/sessions/${sesionId}/guests/${invitado.id}`, { pregunta: `¿Sacar a ${invitado.name} de la clase? Ya no podrá escribir en el chat.` })) asistencia.recargar();
  }

  return (
    <>
    {estudiantes.length === 0 ? <p className="tenue">No hay estudiantes matriculados en este curso.</p> : (
    <div className="tabla-contenedor">
      <table>
        <thead><tr><th>Estudiante</th><th>Asistencia</th></tr></thead>
        <tbody>
          {estudiantes.map((estudiante) => (
            <tr key={estudiante.id}>
              <td>{nombreVisible(estudiante.displayName, estudiante.email)}</td>
              <td className={estudiante.joinedAt ? 'texto-exito' : 'tenue'}>{estudiante.joinedAt ? `Entró: ${fechaHora(estudiante.joinedAt)}` : 'Sin registro'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    )}
    {invitados.length > 0 && (
      <div className="tabla-contenedor">
        <table>
          <thead><tr><th>Invitado (por enlace)</th><th>Entró</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
          <tbody>
            {invitados.map((invitado) => (
              <tr key={invitado.id}>
                <td>{invitado.name} <span className="insignia-rol invitado">Invitado</span></td>
                <td>{fechaHora(invitado.joinedAt)}</td>
                <td>{invitado.removed ? <span className="tenue">Fuera de la clase</span> : <button type="button" className="boton-texto" onClick={() => sacar(invitado)}>Sacar de la clase</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
    </>
  );
}

// Permite programar clases en vivo y revisar la asistencia.
export default function CursoClases() {
  const { id } = useParams();
  const curso = useDatos(`/courses/${id}`);
  const sesiones = useDatos(`/courses/${id}/sessions`);
  // Parte E: si la institución tiene sedes, la clase puede ser presencial o híbrida.
  const sedes = useDatos('/campuses');
  // Fase 6 (14): la sala de MENTOR solo se ofrece si la plataforma la activó y el servidor tiene sus claves.
  const video = useDatos('/video/status');
  const salaDisponible = Boolean(video.datos?.available);
  const aulas = opcionesDeAulas(sedes.datos);
  const [lugar, setLugar] = useState(null);
  const [formulario, setFormulario] = useState(VACIO);
  const [abierta, setAbierta] = useState(null);
  const [chat, setChat] = useState(null);
  const [grabaciones, setGrabaciones] = useState({});
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setFormulario((previo) => ({ ...previo, [campo]: valor }));

  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;

  async function accion(llamada) {
    const respuesta = await ejecutar(llamada);
    if (respuesta) sesiones.recargar();
    return respuesta;
  }

  async function programar(evento) {
    evento.preventDefault();
    const respuesta = await accion(() => api.post(`/courses/${id}/sessions`, {
      title: formulario.title,
      description: formulario.description || undefined,
      startsAt: aIso(formulario.startsAt),
      durationMinutes: Number(formulario.durationMinutes),
      modality: formulario.modality,
      ...(salaDisponible && formulario.modality !== 'in_person' && formulario.videoProvider === 'livekit'
        ? { videoProvider: 'livekit' }
        : { meetingUrl: formulario.modality === 'in_person' ? undefined : formulario.meetingUrl }),
      classroomId: formulario.modality === 'virtual' ? undefined : Number(formulario.classroomId),
    }));
    if (respuesta) { setFormulario(VACIO); celebrarGuardado('¡Clase programada!'); }
  }

  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <Desplegable etiqueta="Programar clase en vivo" sugerirAbierto={sesiones.datos?.length === 0}>
        <form className="tarjeta" onSubmit={programar}>
          <div className="fila-formulario">
            <Campo etiqueta="Título" valor={formulario.title} alCambiar={cambiar('title')} required minLength={2} maxLength={180} />
            <Campo etiqueta="Fecha y hora" tipo="datetime-local" valor={formulario.startsAt} alCambiar={cambiar('startsAt')} required />
            <Campo etiqueta="Duración (min)" tipo="number" min={10} max={480} valor={formulario.durationMinutes} alCambiar={cambiar('durationMinutes')} required />
          </div>
          {aulas.length > 0 && (
            <div className="fila-formulario">
              <Campo etiqueta="Modalidad" tipo="select" valor={formulario.modality} alCambiar={cambiar('modality')} opciones={Object.entries(MODALIDADES).map(([valor, texto]) => ({ valor, texto }))} />
              {formulario.modality !== 'virtual' && (
                <Campo etiqueta="Aula" tipo="select" valor={formulario.classroomId} alCambiar={cambiar('classroomId')} required opciones={[{ valor: '', texto: 'Elige un aula' }, ...aulas]} />
              )}
            </div>
          )}
          {sedes.datos?.length === 0 && <p className="tenue pequeno">Para clases presenciales, la administración debe registrar primero una sede con sus aulas.</p>}
          {salaDisponible && formulario.modality !== 'in_person' && (
            <Campo etiqueta="Dónde será la reunión" tipo="select" valor={formulario.videoProvider} alCambiar={cambiar('videoProvider')}
              opciones={[{ valor: 'external', texto: 'Enlace externo (Meet, Zoom, Teams…)' }, { valor: 'livekit', texto: 'Sala de MENTOR (pruebas, sin grabación)' }]}
              ayuda="La sala de MENTOR se abre dentro de la plataforma; la asistencia se registra igual al entrar." />
          )}
          {formulario.modality !== 'in_person' && !(salaDisponible && formulario.videoProvider === 'livekit') && (
            <Campo etiqueta="Enlace de la reunión (Meet, Zoom, Teams…)" tipo="url" valor={formulario.meetingUrl} alCambiar={cambiar('meetingUrl')}
              placeholder="https://" required ayuda="Los estudiantes solo lo reciben al pulsar Entrar, desde 15 minutos antes; ahí se registra su asistencia." />
          )}
          <Campo etiqueta="Descripción (opcional)" tipo="textarea" filas={2} valor={formulario.description} alCambiar={cambiar('description')} />
          <button type="submit" className="boton" disabled={enviando}>Programar clase</button>
          <MensajeError error={error} />
        </form>
      </Desplegable>

      <MensajeError error={sesiones.error} />
      {sesiones.cargando && !sesiones.datos && <Cargando />}
      {sesiones.datos?.length === 0 && <EstadoVacio ilustracion="calendario" titulo="No hay clases programadas" detalle="Programa la primera clase con el formulario de arriba." />}
      {sesiones.datos?.map((sesion) => (
        <article className="tarjeta sesion con-desplegables" key={sesion.id}>
          <div className="tarjeta-cabecera">
            <div>
              <h3>{sesion.title} <Insignia estado={sesion.state} />{sesion.chatPending > 0 && <span className="chat-pendientes">{sesion.chatPending} {sesion.chatPending === 1 ? 'mensaje sin atender' : 'mensajes sin atender'}</span>}</h3>
              <ul className="meta">
                <li>{fechaHora(sesion.startsAt)}</li>
                <li>{sesion.durationMinutes} min</li>
                <li>{sesion.attendanceCount} asistencia(s) registrada(s){sesion.guestCount > 0 ? ` · ${sesion.guestCount} invitado(s)` : ''}</li>
                {sesion.modality !== 'virtual' && <li>{MODALIDADES[sesion.modality]}{sesion.location ? ` · ${sesion.location.label}` : ' · sin aula'}</li>}
                {sesion.videoProvider === 'livekit' && <li>Sala de MENTOR</li>}
              </ul>
              {sesion.description && <p>{sesion.description}</p>}
            </div>
            {(sesion.state === 'upcoming' || sesion.state === 'live') && <CuentaRegresiva fecha={sesion.startsAt} />}
          </div>
          <div className="acciones">
            {sesion.videoProvider === 'livekit' && (sesion.state === 'upcoming' || sesion.state === 'live') && (
              <Link className={sesion.canJoin ? 'boton' : 'boton secundario'} to={`/clases/${sesion.id}/sala`}>Abrir la sala</Link>
            )}
            {(sesion.state === 'upcoming' || sesion.state === 'live') && sesion.meetingUrl && (
              <a className={sesion.canJoin ? 'boton' : 'boton secundario'} href={sesion.meetingUrl} target="_blank" rel="noopener noreferrer">Abrir reunión</a>
            )}
            {sesion.location && (
              <button type="button" className="boton secundario" aria-expanded={lugar === sesion.id} onClick={() => setLugar(lugar === sesion.id ? null : sesion.id)}>{lugar === sesion.id ? 'Ocultar lugar' : 'Ver lugar'}</button>
            )}
            <button type="button" className="boton secundario" onClick={() => setAbierta(abierta === sesion.id ? null : sesion.id)}>
              {abierta === sesion.id ? 'Ocultar asistencia' : 'Ver asistencia'}
            </button>
            {sesion.videoProvider === 'livekit' && sesion.state !== 'upcoming' && sesion.state !== 'cancelled' && (
              <button type="button" className="boton secundario" aria-expanded={chat === sesion.id} onClick={() => { setChat(chat === sesion.id ? null : sesion.id); if (chat === sesion.id) sesiones.recargar(); }}>
                {chat === sesion.id ? 'Ocultar chat' : 'Ver chat'}
              </button>
            )}
            {sesion.state === 'upcoming' && (
              <button type="button" className="boton secundario" onClick={() => accion(() => api.patch(`/sessions/${sesion.id}`, { status: 'cancelled' }))}>Cancelar clase</button>
            )}
            <button type="button" className="boton peligro" onClick={() => accion(() => api.delete(`/sessions/${sesion.id}`))}>Eliminar</button>
          </div>
          {lugar === sesion.id && <UbicacionClase ubicacion={sesion.location} modalidad={sesion.modality} />}
          {chat === sesion.id && (
            <section className="tarjeta chat-revision" aria-label={`Chat de ${sesion.title}`}>
              <ChatClase esDocente tituloClase={sesion.title} cargar={(despues) => api.get(`/sessions/${sesion.id}/chat?after=${despues}`)}
                enviar={(cuerpo) => api.post(`/sessions/${sesion.id}/chat`, { body: cuerpo })} atender={(cuerpo) => api.post(`/sessions/${sesion.id}/chat/attended`, cuerpo)} />
            </section>
          )}
          {sesion.videoProvider === 'livekit' && (sesion.state === 'upcoming' || sesion.state === 'live') && (
            <Desplegable etiqueta="Enlace para invitados">
              <EnlaceInvitados sesionId={sesion.id} alCambiar={sesiones.recargar} />
            </Desplegable>
          )}
          {sesion.state === 'upcoming' && aulas.length > 0 && (
            <Desplegable etiqueta="Cambiar aula o modalidad">
              <CambiarLugar sesion={sesion} aulas={aulas} alGuardar={sesiones.recargar} />
            </Desplegable>
          )}
          {sesion.state === 'upcoming' && (
            <Desplegable etiqueta="Reprogramar">
              <Reprogramar sesion={sesion} alGuardar={sesiones.recargar} />
            </Desplegable>
          )}
          {sesion.state === 'ended' && (
            <div className="fila-formulario">
              <Campo etiqueta="Enlace de la grabación (opcional)" tipo="url" placeholder="https://"
                valor={grabaciones[sesion.id] ?? sesion.recordingUrl ?? ''} alCambiar={(valor) => setGrabaciones({ ...grabaciones, [sesion.id]: valor })} />
              <button type="button" className="boton secundario"
                onClick={() => accion(() => api.patch(`/sessions/${sesion.id}`, { recordingUrl: (grabaciones[sesion.id] ?? '') || null }))}>Guardar grabación</button>
            </div>
          )}
          {abierta === sesion.id && <Asistencia sesionId={sesion.id} />}
        </article>
      ))}
    </>
  );
}
