import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { LazyMotion, MotionConfig, domMax, m } from 'motion/react';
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
import { moduloDeRuta, modulosDeRol } from '../utils/navegacion.js';
import { useMenosMovimiento, usePantallaAngosta, usePreferenciaNavegacion } from '../hooks/useNavegacionUI.js';
import RielModulos from './RielModulos.jsx';
import BotonesHistorial from './BotonesHistorial.jsx';
import MenuPerfil from './MenuPerfil.jsx';
import BuscadorGlobal from './BuscadorGlobal.jsx';
import { ROLES_CON_PAUSA, rutaConPausa } from '../utils/rutasPausa.js';
import Icono from './Iconos.jsx';
import './InterfazCompacta.css';
import './Navegacion.css';
const MotionDiv = m.div;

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
  const esMovil = usePantallaAngosta();
  const menosMovimiento = useMenosMovimiento();
  const { estado, alternarOculta, alternarCompacta } = usePreferenciaNavegacion(usuario.id);
  const modulos = modulosDeRol(usuario.role);
  const moduloRuta = moduloDeRuta(usuario.role, pathname);
  // El módulo elegido en la barra de iconos; al navegar vuelve al de la página actual.
  const [moduloElegido, setModuloElegido] = useState(moduloRuta);
  useEffect(() => { setModuloElegido(moduloRuta); }, [moduloRuta]);
  const oculta = !esMovil && estado === 'oculta';
  const compacta = !esMovil && estado === 'compacta';
  const transicion = { duration: menosMovimiento ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] };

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
    <NotificacionesProvider key={usuario.id} usuario={usuario}><LazyMotion features={domMax}><MotionConfig reducedMotion={menosMovimiento ? 'always' : 'user'}><div className={`app aula ${menuAbierto ? 'menu-abierto' : ''} ${oculta ? 'barra-reducida' : ''} navegacion-${esMovil ? 'movil' : estado} ${['student', 'teacher'].includes(usuario.role) ? 'con-navegacion-inferior' : ''}`}>
      <a inert={menuAbierto} className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="cabecera" inert={menuAbierto}>
        <button ref={disparador} type="button" className="boton-menu" aria-label="Abrir menú" aria-expanded={menuAbierto}
          aria-controls="barra-lateral" onClick={() => setRutaMenu(pathname)}>
          <span aria-hidden="true" />
        </button>
        <button type="button" className="boton-contraer-barra" aria-label={oculta ? 'Expandir navegación' : 'Contraer navegación'}
          aria-expanded={!oculta} aria-controls="barra-lateral" onClick={alternarOculta}>
          <Icono nombre="panel" />
        </button>
        <BotonesHistorial />
        <Logo como={Link} to="/" aria-label="MENTOR IA, ir al inicio" />
        <div className="perfil">
          <BuscadorGlobal />
          <EnlaceNotificaciones />
          {/* En escritorio la cuenta vive abajo en la barra de iconos; aquí aparece si esa barra no se ve. */}
          {(esMovil || oculta) && <MenuPerfil rolVisible={ROLES[usuario.role]} />}
        </div>
      </header>
      <div className="aula-cuerpo">
        {!esMovil && (
          <MotionDiv className="riel-marco" inert={oculta} data-plegada={oculta || undefined}
            initial={false} animate={{ width: oculta ? 0 : 64 }} transition={transicion}>
            <RielModulos modulos={modulos} moduloRuta={moduloRuta} seleccionado={moduloElegido} alElegir={setModuloElegido}
              compacta={compacta} alternarCompacta={alternarCompacta} rolVisible={ROLES[usuario.role]} />
          </MotionDiv>
        )}
        {esMovil ? (
          <div className="barra-lateral-marco movil" key="movil">
            <BarraLateral esMovil abierto={menuAbierto} cerrarRef={cerrar} rolVisible={ROLES[usuario.role]} alCerrar={descartarMenu} />
          </div>
        ) : (
          <MotionDiv className="barra-lateral-marco" key="escritorio" inert={oculta || compacta} data-plegada={oculta || compacta || undefined}
            initial={false} animate={{ width: oculta || compacta ? 0 : 248 }} transition={transicion}>
            <BarraLateral modulo={moduloElegido} abierto={false} cerrarRef={cerrar} rolVisible={ROLES[usuario.role]} alCerrar={descartarMenu} />
          </MotionDiv>
        )}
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
    </div></MotionConfig></LazyMotion></NotificacionesProvider>
  );
}
