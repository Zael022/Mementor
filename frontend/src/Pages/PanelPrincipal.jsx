import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Icono from '../Componentes/Iconos.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { nombreVisible } from '../utils/nombres.js';
import { fechaHora } from '../utils/fechas.js';
import './PanelPrincipal.css';

const DESCRIPCIONES = {
  teacher: 'Revisa tus cursos, entregas y próximas clases.',
  student: 'Consulta tus cursos, tareas y próximas clases.',
  institution_admin: 'Consulta un resumen de tu institución.',
  platform_admin: 'Consulta un resumen de la plataforma.',
  auditor: 'Consulta los registros y herramientas de auditoría.',
  learner: 'Continúa aprendiendo y explora tus recomendaciones.',
};

function Valor({ recurso, calcular }) {
  if (recurso.cargando && !recurso.datos) return <span className="panel-resumen-estado">Cargando…</span>;
  if (recurso.error || !recurso.datos) return <span className="panel-resumen-estado">No disponible</span>;
  const valor = calcular(recurso);
  return valor == null ? <span className="panel-resumen-estado">No disponible</span> : valor;
}

function Tarjeta({ titulo, icono, destino, detalle, recurso, calcular }) {
  return <Link className="panel-resumen-tarjeta" to={destino}><span className="panel-resumen-icono"><Icono nombre={icono} tamano={23} /></span><span className="panel-resumen-valor">{recurso ? <Valor recurso={recurso} calcular={calcular} /> : 'Ver'}</span><strong>{titulo}</strong><span className="panel-resumen-detalle">{detalle}</span></Link>;
}

function Lista({ titulo, recurso, filas, vacio, destino, textoEnlace }) {
  return <section className="panel-resumen-seccion"><div className="panel-resumen-seccion-cabecera"><h2>{titulo}</h2><Link to={destino}>{textoEnlace || 'Ver más'}</Link></div>
    {recurso.cargando && !recurso.datos ? <p className="tenue">Cargando…</p> : recurso.error || !recurso.datos ? <p role="status" className="tenue">No se pudo cargar esta información.</p> : filas.length === 0 ? <p className="tenue">{vacio}</p> : <ul>{filas.map((fila) => <li key={fila.id}><span><strong>{fila.titulo}</strong>{fila.detalle && <small>{fila.detalle}</small>}</span>{fila.fecha && <span className="panel-resumen-fecha">{fila.fecha}</span>}</li>)}</ul>}
  </section>;
}

function PanelPorRol({ usuario }) {
  const rol = usuario.role;
  const rango = useMemo(() => {
    const inicio = new Date(); const fin = new Date(inicio.getTime() + 7 * 86400000);
    return `/me/calendar?from=${encodeURIComponent(inicio.toISOString())}&to=${encodeURIComponent(fin.toISOString())}`;
  }, []);
  const rutas = {
    teacher: ['/courses?limit=3', '/me/todo', rango],
    student: ['/me/home', null, null],
    learner: ['/courses?limit=3', '/catalog/recommendations', null],
    institution_admin: ['/users?limit=3', '/courses?limit=3', '/me/todo'],
    platform_admin: ['/institutions?limit=3', '/audit-logs?limit=3', null],
    auditor: ['/audit-logs?limit=3', null, null],
  }[rol] || [null, null, null];
  const primero = useDatos(rutas[0]);
  const segundo = useDatos(rutas[1]);
  const tercero = useDatos(rutas[2]);
  const nombre = nombreVisible(usuario.displayName, usuario.email, '').split(' ')[0];
  const total = (recurso) => recurso.meta?.total ?? null;
  const revisiones = (recurso) => { const cantidad = recurso.datos?.toReview?.length; return cantidad == null ? null : cantidad >= 200 ? '200+' : cantidad; };
  const proximas = (tercero.datos?.items || []).filter((item) => item.type === 'session');
  const sesiones = rol === 'student' ? primero.datos?.sessions || [] : proximas;
  const tareas = rol === 'student' ? primero.datos?.assignments || [] : segundo.datos?.toReview || [];
  const tarjetas = {
    teacher: [
      { titulo: 'Mis cursos', icono: 'cursos', destino: '/docente/cursos', detalle: 'Cursos que impartes.', recurso: primero, calcular: total },
      { titulo: 'Por revisar', icono: 'revisar', destino: '/pendientes', detalle: 'Entregas pendientes de calificación.', recurso: segundo, calcular: revisiones },
      { titulo: 'Clases próximas', icono: 'calendario', destino: '/calendario', detalle: 'Clases en los próximos 7 días.', recurso: tercero, calcular: () => proximas.length },
    ],
    student: [
      { titulo: 'Mis cursos', icono: 'cursos', destino: '/estudiante/cursos', detalle: 'Cursos en los que estás matriculado.', recurso: primero, calcular: (r) => r.datos?.courses?.length },
      { titulo: 'Pendientes', icono: 'pendientes', destino: '/pendientes', detalle: 'Tareas pendientes de entrega.', recurso: primero, calcular: (r) => r.datos?.assignments?.length },
      { titulo: 'Clases próximas', icono: 'calendario', destino: '/calendario', detalle: 'Próximas clases mostradas.', recurso: primero, calcular: (r) => r.datos?.sessions?.length === 5 ? '5+' : r.datos?.sessions?.length },
    ],
    learner: [
      { titulo: 'Mis cursos', icono: 'cursos', destino: '/aprendiz/inicio', detalle: 'Tus cursos matriculados.', recurso: primero, calcular: total },
      { titulo: 'Recomendaciones', icono: 'libro', destino: '/aprendiz/inicio', detalle: 'Sugerencias disponibles.', recurso: segundo, calcular: (r) => r.datos?.results?.length },
      { titulo: 'Catálogo', icono: 'buscar', destino: '/catalogo', detalle: 'Explora nuevos cursos.' },
    ],
    institution_admin: [
      { titulo: 'Personas', icono: 'personas', destino: '/admin/usuarios', detalle: 'Usuarios de la institución.', recurso: primero, calcular: total },
      { titulo: 'Cursos', icono: 'cursos', destino: '/admin/cursos', detalle: 'Cursos de la institución.', recurso: segundo, calcular: total },
      { titulo: 'Por revisar', icono: 'revisar', destino: '/pendientes', detalle: 'Entregas pendientes de calificación.', recurso: tercero, calcular: revisiones },
    ],
    platform_admin: [
      { titulo: 'Instituciones', icono: 'instituciones', destino: '/plataforma/instituciones', detalle: 'Instituciones registradas.', recurso: primero, calcular: total },
      { titulo: 'Eventos registrados', icono: 'bitacora', destino: '/admin/auditoria', detalle: 'Eventos de plataforma en la bitácora.', recurso: segundo, calcular: total },
      { titulo: 'Catálogo', icono: 'cursos', destino: '/plataforma/catalogo', detalle: 'Ir a la moderación del catálogo.' },
    ],
    auditor: [
      { titulo: 'Eventos registrados', icono: 'bitacora', destino: '/auditoria/bitacora', detalle: 'Eventos disponibles en la bitácora.', recurso: primero, calcular: total },
      { titulo: 'Gobernanza', icono: 'gobernanza', destino: '/auditoria/gobernanza', detalle: 'Consultar solicitudes y registros.' },
      { titulo: 'Alertas', icono: 'alerta', destino: '/auditoria/alertas', detalle: 'Consultar alertas de convivencia.' },
    ],
  }[rol] || [];
  return <div className="panel-resumen"><header><p className="panel-resumen-etiqueta">PANEL PRINCIPAL</p><h1>{nombre ? `Hola, ${nombre}` : 'Panel principal'}</h1><p className="tenue">{DESCRIPCIONES[rol]}</p></header>
    <div className="panel-resumen-tarjetas">{tarjetas.map((tarjeta) => <Tarjeta key={tarjeta.titulo} {...tarjeta} />)}</div>
    {(rol === 'teacher' || rol === 'student') && <div className="panel-resumen-detalles">
      <Lista titulo="Próximas clases" recurso={rol === 'teacher' ? tercero : primero} destino="/calendario" vacio="No hay clases próximas." filas={sesiones.slice(0, 3).map((item) => ({ id: item.id, titulo: item.title, detalle: item.courseTitle, fecha: fechaHora(item.at || item.startsAt) }))} />
      <Lista titulo={rol === 'teacher' ? 'Trabajos por revisar' : 'Tareas pendientes'} recurso={rol === 'teacher' ? segundo : primero} destino="/pendientes" vacio={rol === 'teacher' ? 'No hay entregas por revisar.' : 'No tienes tareas pendientes.'} filas={tareas.slice(0, 3).map((item) => ({ id: rol === 'teacher' ? item.submissionId : item.id, titulo: rol === 'teacher' ? item.assignmentTitle : item.title, detalle: item.courseTitle, fecha: rol === 'student' && item.dueAt ? fechaHora(item.dueAt) : null }))} />
    </div>}
    {rol === 'learner' && <div className="panel-resumen-detalles"><Lista titulo="Mis cursos" recurso={primero} destino="/aprendiz/inicio" vacio="Todavía no tienes cursos matriculados." filas={(primero.datos || []).map((curso) => ({ id: curso.id, titulo: curso.title }))} /><Lista titulo="Te puede interesar" recurso={segundo} destino="/aprendiz/inicio" vacio="No hay recomendaciones disponibles por ahora." filas={(segundo.datos?.results || []).slice(0, 3).map((curso) => ({ id: curso.id, titulo: curso.title, detalle: curso.institution }))} /></div>}
    {rol === 'institution_admin' && <div className="panel-resumen-detalles"><Lista titulo="Personas" recurso={primero} destino="/admin/usuarios" vacio="No hay personas registradas." filas={(primero.datos || []).map((persona) => ({ id: persona.id, titulo: nombreVisible(persona.displayName, persona.email), detalle: persona.email }))} /><Lista titulo="Cursos" recurso={segundo} destino="/admin/cursos" vacio="No hay cursos registrados." filas={(segundo.datos || []).map((curso) => ({ id: curso.id, titulo: curso.title, detalle: curso.code }))} /></div>}
    {rol === 'platform_admin' && <div className="panel-resumen-detalles"><Lista titulo="Instituciones" recurso={primero} destino="/plataforma/instituciones" vacio="No hay instituciones registradas." filas={(primero.datos || []).map((institucion) => ({ id: institucion.id, titulo: institucion.name }))} /><Lista titulo="Últimos eventos" recurso={segundo} destino="/admin/auditoria" vacio="No hay eventos registrados." filas={(segundo.datos || []).map((evento) => ({ id: evento.id, titulo: evento.action, detalle: evento.resourceType, fecha: evento.createdAt ? fechaHora(evento.createdAt) : null }))} /></div>}
    {rol === 'auditor' && <div className="panel-resumen-detalles"><Lista titulo="Últimos eventos" recurso={primero} destino="/auditoria/bitacora" vacio="No hay eventos registrados." filas={(primero.datos || []).map((evento) => ({ id: evento.id, titulo: evento.action, detalle: evento.resourceType, fecha: evento.createdAt ? fechaHora(evento.createdAt) : null }))} /></div>}
  </div>;
}

export default function PanelPrincipal() {
  const { usuario } = useSesion();
  return <PanelPorRol key={`${usuario.id}-${usuario.role}`} usuario={usuario} />;
}
