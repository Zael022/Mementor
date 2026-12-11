import { NavLink } from 'react-router-dom';
import Icono from './Iconos.jsx';

const ACCESOS = {
  student: [
    { to: '/estudiante/cursos', texto: 'Clases', icono: 'cursos' },
    { to: '/pendientes', texto: 'Pendientes', icono: 'pendientes' },
    { to: '/estudiante/inicio', texto: 'Inicio', icono: 'inicio' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/asistentes', texto: 'Mentor IA', icono: 'asistentes' },
  ],
  teacher: [
    { to: '/docente/cursos', texto: 'Clases', icono: 'cursos' },
    { to: '/pendientes', texto: 'Por revisar', icono: 'revisar' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/asistentes', texto: 'Mentor IA', icono: 'asistentes' },
  ],
};

export default function NavegacionInferior({ rol }) {
  const accesos = ACCESOS[rol];
  if (!accesos) return null;
  const enlace = ({ to, texto, icono }) => (
    <NavLink key={to} to={to}>
      <Icono nombre={icono} /><span>{texto}</span>
    </NavLink>
  );
  return (
    <nav className={`navegacion-inferior${rol === 'student' ? ' con-inicio-central' : ''}`} aria-label="Accesos principales">
      {rol === 'student' ? (
        <>
          <div className="navegacion-grupo">{accesos.slice(0, 2).map(enlace)}</div>
          {enlace(accesos[2])}
          <div className="navegacion-grupo">{accesos.slice(3).map(enlace)}</div>
        </>
      ) : accesos.map(enlace)}
    </nav>
  );
}
