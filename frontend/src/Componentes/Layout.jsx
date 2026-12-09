import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import AvisoConsentimiento from './AvisoConsentimiento.jsx';
import Logo from './Logo.jsx';
import BarraLateral from './BarraLateral.jsx';
import NavegacionInferior from './NavegacionInferior.jsx';
import EnlaceNotificaciones from './EnlaceNotificaciones.jsx';
import { NotificacionesProvider } from '../context/NotificacionesContext.jsx';
import { Cargando } from './Estados.jsx';
import LimiteErrores from './LimiteErrores.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { tituloDe } from '../utils/titulos.js';
import { nombreVisible } from '../utils/nombres.js';
import { ROLES_CON_PAUSA, rutaConPausa } from '../utils/rutasPausa.js';
import './InterfazCompacta.css';

// Pausa paseante se carga aparte: no pesa en la carga inicial ni en las páginas donde no aparece.
const PausaPaseante = lazy(() => import('./PausaPaseante.jsx'));
// Aviso de indicadores de dedicación (Parte B): se carga solo para quien aún no lo vio.
const AvisoActividad = lazy(() => import('./AvisoActividad.jsx'));

const ROLES = {
  platform_admin: 'Administración de plataforma',
  institution_admin: 'Administración de institución',
  teacher: 'Docente',
  student: 'Estudiante',
  learner: 'Aprendizaje personal',
  auditor: 'Auditoría',
};

// Estructura tipo aula: barra superior, barra lateral con las clases y el contenido de cada página.
export default function Layout() {
  const { usuario, preferencias } = useSesion();
  const { pathname } = useLocation();
  // Solo quien estudia (estudiante o aprendiz), en sus páginas generales, con las mascotas visibles y sin esconderla por hoy.
  const conPausa = ROLES_CON_PAUSA.includes(usuario.role) && rutaConPausa(pathname)
    && preferencias?.showMascots !== false && !preferencias?.pausaHidden && !preferencias?.pausaHiddenToday;
  const principal = useRef(null);
  const disparador = useRef(null);
  const cerrar = useRef(null);
  const primeraVisita = useRef(true);
  const [rutaMenu, setRutaMenu] = useState(null);
  const menuAbierto = rutaMenu === pathname;
  const [barraReducida, setBarraReducida] = useState(false);

  // Al cambiar de página actualiza el título, cierra el menú móvil y lleva el foco al contenido.
  useEffect(() => {
    document.title = tituloDe(pathname);
    setRutaMenu(null);
    if (primeraVisita.current) {
      primeraVisita.current = false;
      return undefined;
    }
    principal.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pathname]);

  const descartarMenu = () => {
    setRutaMenu(null);
    requestAnimationFrame(() => disparador.current?.focus());
  };

  useEffect(() => {
    if (!menuAbierto) return undefined;
    cerrar.current?.focus();
    const pantalla = window.matchMedia('(max-width: 900px)');
    const alAmpliar = (evento) => { if (!evento.matches) setRutaMenu(null); };
    pantalla.addEventListener('change', alAmpliar);
    return () => pantalla.removeEventListener('change', alAmpliar);
  }, [menuAbierto]);

  return (
    <NotificacionesProvider key={usuario.id} usuario={usuario}><div className={`app aula ${menuAbierto ? 'menu-abierto' : ''} ${barraReducida ? 'barra-reducida' : ''} ${['student', 'teacher'].includes(usuario.role) ? 'con-navegacion-inferior' : ''}`}>
      <a inert={menuAbierto} className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="cabecera" inert={menuAbierto}>
        <button ref={disparador} type="button" className="boton-menu" aria-label="Abrir menú" aria-expanded={menuAbierto}
          aria-controls="barra-lateral" onClick={() => setRutaMenu(pathname)}>
          <span aria-hidden="true" />
        </button>
        <button type="button" className="boton-contraer-barra" aria-label={barraReducida ? 'Expandir navegación' : 'Contraer navegación'}
          aria-expanded={!barraReducida} aria-controls="barra-lateral" onClick={() => setBarraReducida((reducida) => !reducida)}>
          <span aria-hidden="true">☰</span>
        </button>
        <Logo como={Link} to="/" aria-label="MENTOR IA, ir al inicio" />
        <div className="perfil">
          <EnlaceNotificaciones />
          <Link to="/configuracion" className="perfil-enlace" aria-label="Configuración de tu perfil">
            <Avatar nombre={nombreVisible(usuario.displayName, usuario.email)} url={usuario.avatarUrl} className="perfil-inicial" />
          </Link>
          <div className="perfil-nombre">
            <strong>{nombreVisible(usuario.displayName, usuario.email)}</strong>
            <span>{ROLES[usuario.role]}{usuario.institutionName ? `, ${usuario.institutionName}` : ''}</span>
          </div>
        </div>
      </header>
      <div className="aula-cuerpo">
        <BarraLateral abierto={menuAbierto} cerrarRef={cerrar} rolVisible={ROLES[usuario.role]} alCerrar={descartarMenu} />
        <AvisoConsentimiento />
        {/* Velo que cierra el menú al tocar fuera en pantallas angostas. */}
        <div className="velo" aria-hidden="true" onClick={descartarMenu} />
        <main id="contenido" className="contenido" key={pathname} ref={principal} tabIndex={-1} inert={menuAbierto}>
          {usuario.role === 'student' && preferencias && preferencias.activityNoticeSeen === false && <Suspense fallback={null}><AvisoActividad /></Suspense>}
          <LimiteErrores><Suspense fallback={<Cargando />}><Outlet /></Suspense></LimiteErrores>
        </main>
      </div>
      <NavegacionInferior rol={usuario.role} />
      {conPausa && !menuAbierto && <Suspense fallback={null}><PausaPaseante /></Suspense>}
    </div></NotificacionesProvider>
  );
}
