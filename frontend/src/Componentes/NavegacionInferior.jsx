import { NavLink } from 'react-router-dom';
import Icono from './Iconos.jsx';

const ACCESOS = {
  student: [
    { to: '/estudiante/inicio', texto: 'Inicio', icono: 'inicio' },
    { to: '/estudiante/cursos', texto: 'Clases', icono: 'cursos' },
    { to: '/pendientes', texto: 'Pendientes', icono: 'pendientes' },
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
  return (
    <nav className="navegacion-inferior" aria-label="Accesos principales">
      {accesos.map(({ to, texto, icono }) => (
        <NavLink key={to} to={to}>
          <Icono nombre={icono} /><span>{texto}</span>
        </NavLink>
      ))}
    </nav>
  );
}
