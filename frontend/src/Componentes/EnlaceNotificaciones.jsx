import { Link } from 'react-router-dom';
import { useNotificaciones } from '../context/NotificacionesContext.jsx';
import './Notificaciones.css';

export function Campana() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>; }

export default function EnlaceNotificaciones() {
  const { pendientes, error, cargando } = useNotificaciones();
  return <Link to="/notificaciones" className="notificaciones-enlace" aria-label={error || cargando ? 'Notificaciones' : `Notificaciones, ${pendientes} sin leer`}><Campana />{!error && !cargando && pendientes > 0 && <span aria-hidden="true">{pendientes > 9 ? '9+' : pendientes}</span>}</Link>;
}
