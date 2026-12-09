import { NavLink, useLocation } from 'react-router-dom';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { colorDeCurso, rutaDeCurso } from '../utils/cursos.js';
import CambiarPerfil from './CambiarPerfil.jsx';
import Icono from './Iconos.jsx';

// Enlaces generales de cada rol; las clases se agregan debajo para docentes y estudiantes.
const GENERAL = {
  platform_admin: [
    { to: '/plataforma/instituciones', texto: 'Instituciones', icono: 'instituciones' },
    { to: '/plataforma/crm-instituciones', texto: 'Seguimiento institucional', icono: 'instituciones' },
    { to: '/plataforma/catalogo', texto: 'Moderación del catálogo', icono: 'cursos' },
    { to: '/admin/auditoria', texto: 'Auditoría', icono: 'bitacora' },
    { to: '/admin/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
  ],
  institution_admin: [
    { to: '/admisiones', texto: 'Admisiones', icono: 'personas' },
    { to: '/admin/usuarios', texto: 'Usuarios', icono: 'personas' },
    { to: '/admin/cursos', texto: 'Cursos', icono: 'cursos' },
    { to: '/admin/catalogo', texto: 'Catálogo público', icono: 'cursos' },
    { to: '/admin/ventas', texto: 'Ventas del catálogo', icono: 'consumo' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/admin/drive', texto: 'Drive', icono: 'drive' },
    { to: '/admin/consumo', texto: 'Consumo IA', icono: 'consumo' },
    { to: '/admin/dedicacion', texto: 'Dedicación', icono: 'progreso' },
    { to: '/admin/alertas', texto: 'Alertas de convivencia', icono: 'alerta' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
    { to: '/admin/auditoria', texto: 'Auditoría', icono: 'bitacora' },
    { to: '/admin/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
  ],
  // Auditoría: solo lectura de bitácoras y gobernanza.
  auditor: [
    { to: '/admisiones', texto: 'Embudo de admisiones', icono: 'progreso' },
    { to: '/auditoria/bitacora', texto: 'Bitácora', icono: 'bitacora' },
    { to: '/auditoria/dedicacion', texto: 'Dedicación', icono: 'progreso' },
    { to: '/auditoria/alertas', texto: 'Alertas de convivencia', icono: 'alerta' },
    { to: '/auditoria/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
  ],
  teacher: [
    { to: '/admisiones/candidatos', texto: 'Admisiones asignadas', icono: 'personas' },
    { to: '/docente/cursos', texto: 'Página principal', icono: 'inicio' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/pendientes', texto: 'Por revisar', icono: 'revisar' },
    { to: '/foros', texto: 'Sala de docentes', icono: 'foro' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
  ],
  // Partes J1 y J2: quien aprende por su cuenta tiene su página principal y el catálogo.
  learner: [
    { to: '/aprendiz/inicio', texto: 'Página principal', icono: 'inicio' },
    { to: '/catalogo', texto: 'Catálogo de cursos', icono: 'cursos' },
    { to: '/foros', texto: 'Sala del catálogo', icono: 'foro' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/aprendiz/pagos', texto: 'Mis pagos', icono: 'pendientes' },
  ],
  student: [
    { to: '/estudiante/inicio', texto: 'Página principal', icono: 'inicio' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/pendientes', texto: 'Pendientes', icono: 'pendientes' },
    { to: '/estudiante/plan', texto: 'Mi plan', icono: 'plan' },
    { to: '/estudiante/progreso', texto: 'Mi progreso', icono: 'progreso' },
    { to: '/estudiante/actividad', texto: 'Mi actividad', icono: 'actividad' },
    { to: '/foros', texto: 'Sala de estudiantes', icono: 'foro' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
  ],
};

function agruparOpciones(opciones) {
  const grupos = new Map();
  for (const opcion of opciones) {
    let grupo = 'Principal';
    if (opcion.to.startsWith('/asistentes')) grupo = 'Inteligencia artificial';
    else if (/^\/(foros|biblioteca|sedes)(\/|$)/.test(opcion.to)) grupo = 'Recursos';
    else if (/^\/(admin|plataforma|auditoria|admisiones)(\/|$)/.test(opcion.to)) grupo = 'Gestión';
    if (!grupos.has(grupo)) grupos.set(grupo, []);
    grupos.get(grupo).push(opcion);
  }
  return ['Principal', 'Gestión', 'Recursos', 'Inteligencia artificial']
    .filter((grupo) => grupos.has(grupo)).map((grupo) => [grupo, grupos.get(grupo)]);
}

// Barra lateral tipo aula: accesos generales, la lista de clases y la configuración.
export default function BarraLateral({ abierto, cerrarRef, rolVisible, alCerrar }) {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const conClases = ['teacher', 'student', 'learner'].includes(usuario.role);
  const cursos = useDatos(conClases ? '/courses?limit=100' : null);

  return (
    <div id="barra-lateral" className="barra-lateral" role={abierto ? 'dialog' : undefined}
      aria-modal={abierto || undefined} aria-label={abierto ? 'Menú de MENTOR IA' : undefined}
      onKeyDown={abierto ? (evento) => {
        if (evento.key === 'Escape') { evento.preventDefault(); alCerrar(); }
        if (evento.key !== 'Tab') return;
        const controles = [...evento.currentTarget.querySelectorAll('button, a[href], select')].filter((control) => !control.disabled && control.getClientRects().length);
        const extremo = evento.shiftKey ? controles[0] : controles.at(-1);
        if (evento.target === extremo) {
          evento.preventDefault();
          (evento.shiftKey ? controles.at(-1) : controles[0])?.focus();
        }
      } : undefined}
      onClick={abierto ? (evento) => {
        const enlace = evento.target.closest('a[href]');
        if (enlace && new URL(enlace.href).pathname === pathname) alCerrar();
      } : undefined}>
      <div className="barra-cabecera-movil">
        <button ref={cerrarRef} type="button" className="boton secundario" onClick={alCerrar}>Cerrar menú</button>
        <p>Perfil activo · <strong>{rolVisible}</strong></p>
      </div>
      <CambiarPerfil />
      <nav aria-label="Navegación principal">
      <ul><li><NavLink to="/panel"><Icono nombre="inicio" />Panel principal</NavLink></li></ul>
      {agruparOpciones(GENERAL[usuario.role]).map(([titulo, opciones]) => (
        <section key={titulo}>
          <h2 className="barra-titulo">{titulo}</h2>
          <ul>{opciones.map((opcion) => (
            <li key={opcion.to}><NavLink to={opcion.to} end={opcion.to.endsWith('/cursos')}><Icono nombre={opcion.icono} />{opcion.texto}</NavLink></li>
          ))}</ul>
        </section>
      ))}

      {conClases && (
        <>
          <h2 className="barra-titulo">{usuario.role === 'teacher' ? 'Clases que impartes' : 'Clases que cursas'}</h2>
          <ul className="barra-clases">
            {cursos.datos?.length === 0 && <li className="tenue pequeno barra-vacia">Aún no tienes clases.</li>}
            {cursos.datos?.map((curso) => (
              <li key={curso.id}>
                {/* La clase queda marcada en cualquiera de sus pestañas. */}
                <NavLink to={rutaDeCurso(usuario.role, curso.id)}
                  className={pathname.match(new RegExp(`/cursos/${curso.id}(/|$)`)) ? 'active' : undefined}>
                  <span className="inicial-curso" style={{ background: colorDeCurso(curso.id) }} aria-hidden="true">{curso.title.charAt(0).toUpperCase()}</span>
                  <span className="nombre-curso" title={curso.title}>{curso.title}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Cerrar sesión y los documentos legales están dentro de Configuración. */}
      <ul className="barra-pie">
        <li><NavLink to="/configuracion"><Icono nombre="ajustes" />Configuración</NavLink></li>
      </ul>
      </nav>
    </div>
  );
}
