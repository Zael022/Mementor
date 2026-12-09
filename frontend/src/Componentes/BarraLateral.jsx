import { useEffect, useId, useState } from 'react';
import { Link, useLocation, useMatch } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { colorDeCurso, rutaDeCurso } from '../utils/cursos.js';
import {
  PESTANAS_GESTION, PESTANAS_SOLO_DOCENTE, SECCIONES_ESTUDIANTE, modulosDeRol, patronCurso, tieneClases,
} from '../utils/navegacion.js';
import CambiarPerfil from './CambiarPerfil.jsx';
import Icono from './Iconos.jsx';
import { GrupoIndicadores, MarcasIndicador, useSenalar } from './Indicadores.jsx';
const MotionDiv = m.div;
const MotionUl = m.ul;
const MotionSvg = m.svg;

const ALTURA = { duration: 0.28, ease: [0.22, 1, 0.36, 1] };

// Enlace con los indicadores compartidos; «activo» permite marcar páginas que no coinciden solo por la ruta.
function EnlaceNav({ to, end = false, activo, children, className = '' }) {
  const ruta = to.split('?')[0];
  const coincide = useMatch({ path: ruta, end });
  const marcado = activo ?? Boolean(coincide);
  const senalar = useSenalar(to);
  return (
    <Link to={to} {...senalar} className={`enlace-nav ${marcado ? 'active' : ''} ${className}`} aria-current={marcado ? 'page' : undefined}>
      <MarcasIndicador clave={to} activo={marcado} />
      {children}
    </Link>
  );
}

// Flecha que gira al abrir un submenú.
function Chevron({ abierto }) {
  return (
    <MotionSvg className="chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"
      animate={{ rotate: abierto ? 90 : 0 }} transition={ALTURA}>
      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </MotionSvg>
  );
}

// Submenú con altura animada: los elementos de abajo se desplazan con él.
function Submenu({ abierto, id, children, className = '' }) {
  return (
    <AnimatePresence initial={false}>
      {abierto && (
        <MotionUl key="submenu" id={id} className={`submenu ${className}`}
          initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={ALTURA}>
          {children}
        </MotionUl>
      )}
    </AnimatePresence>
  );
}

// Secciones de una clase según el rol; el alumnado navega con ?seccion= dentro de la misma página.
function seccionesDeCurso(rol, id, pathname, search) {
  if (rol === 'student') {
    const base = `/estudiante/cursos/${id}`;
    const actual = new URLSearchParams(search).get('seccion') || 'novedades';
    return SECCIONES_ESTUDIANTE.map(({ id: seccion, texto }) => ({
      to: `${base}?seccion=${seccion}`, texto, activo: pathname === base && (actual === seccion || (seccion === 'trabajo' && !SECCIONES_ESTUDIANTE.some((otra) => otra.id === actual))),
    }));
  }
  if (rol === 'teacher') {
    const base = `/docente/cursos/${id}`;
    return [...PESTANAS_GESTION, ...PESTANAS_SOLO_DOCENTE].map(([ruta, texto]) => ({ to: `${base}/${ruta}`, texto, activo: pathname === `${base}/${ruta}` }));
  }
  return [];
}

// Clase con sus secciones como submenú (componente 04): chevron, línea de jerarquía y sección marcada.
function CursoNavegable({ curso, rol }) {
  const { pathname, search } = useLocation();
  const idSubmenu = useId();
  const enCurso = patronCurso(rol, curso.id).test(pathname);
  const [abierto, setAbierto] = useState(enCurso);
  useEffect(() => { if (enCurso) setAbierto(true); }, [enCurso]);
  const secciones = seccionesDeCurso(rol, curso.id, pathname, search);
  const conSubmenu = secciones.length > 0;
  const marcadaHija = conSubmenu && abierto && secciones.some((seccion) => seccion.activo);

  return (
    <li className={`curso-navegable ${enCurso ? 'contiene-activo' : ''}`}>
      <div className="fila-curso">
        <EnlaceNav to={rutaDeCurso(rol, curso.id)} activo={enCurso && !marcadaHija}>
          <span className="inicial-curso" style={{ background: colorDeCurso(curso.id) }} aria-hidden="true">{curso.title.charAt(0).toUpperCase()}</span>
          <span className="nombre-curso" title={curso.title}>{curso.title}</span>
        </EnlaceNav>
        {conSubmenu && (
          <button type="button" className="boton-submenu" aria-expanded={abierto} aria-controls={idSubmenu}
            aria-label={`${abierto ? 'Ocultar' : 'Mostrar'} secciones de ${curso.title}`} onClick={() => setAbierto((valor) => !valor)}>
            <Chevron abierto={abierto} />
          </button>
        )}
      </div>
      {conSubmenu && (
        <Submenu abierto={abierto} id={idSubmenu} className="submenu-jerarquia">
          {secciones.map((seccion) => (
            <li key={seccion.to}><EnlaceNav to={seccion.to} activo={seccion.activo}>{seccion.texto}</EnlaceNav></li>
          ))}
        </Submenu>
      )}
    </li>
  );
}

function ListaClases({ rol }) {
  const cursos = useDatos('/courses?limit=100');
  return (
    <ul className="barra-clases">
      {cursos.cargando && <li className="tenue pequeno barra-vacia">Cargando clases…</li>}
      {cursos.error && <li className="pequeno texto-error barra-vacia">No se pudieron cargar las clases.</li>}
      {cursos.datos?.length === 0 && <li className="tenue pequeno barra-vacia">Aún no tienes clases.</li>}
      {cursos.datos?.map((curso) => <CursoNavegable key={curso.id} curso={curso} rol={rol} />)}
    </ul>
  );
}

function EnlacesModulo({ modulo, rol }) {
  if (modulo.id === 'clases') return <ListaClases rol={rol} />;
  return (
    <ul>{modulo.enlaces.map((enlace) => (
      <li key={enlace.to}><EnlaceNav to={enlace.to} end={enlace.to.endsWith('/cursos')}><Icono nombre={enlace.icono} />{enlace.texto}</EnlaceNav></li>
    ))}</ul>
  );
}

const tituloClases = (rol) => (rol === 'teacher' ? 'Clases que impartes' : 'Clases que cursas');

// En el cajón del teléfono cada módulo es una sección plegable; empiezan abiertas para tener todo a mano.
function SeccionMovil({ modulo, rol }) {
  const [abierta, setAbierta] = useState(true);
  const id = useId();
  const titulo = modulo.id === 'clases' ? tituloClases(rol) : modulo.texto;
  return (
    <section>
      <h2 className="barra-titulo">
        <button type="button" className="barra-titulo-boton" aria-expanded={abierta} aria-controls={id} onClick={() => setAbierta((valor) => !valor)}>
          <span>{titulo}</span><Chevron abierto={abierta} />
        </button>
      </h2>
      <AnimatePresence initial={false}>
        {abierta && (
          <MotionDiv key="contenido" id={id} className="seccion-movil" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={ALTURA}>
            <EnlacesModulo modulo={modulo} rol={rol} />
          </MotionDiv>
        )}
      </AnimatePresence>
    </section>
  );
}

// Barra contextual: en escritorio muestra el módulo elegido en la barra de módulos;
// en pantallas angostas es un cajón con todos los módulos.
export default function BarraLateral({ abierto, cerrarRef, rolVisible, alCerrar, modulo, esMovil }) {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const modulos = modulosDeRol(usuario.role);
  const elegido = modulos.find((opcion) => opcion.id === modulo) || modulos[0];
  const titulo = elegido?.id === 'clases' && tieneClases(usuario.role) ? tituloClases(usuario.role) : elegido?.texto;

  return (
    <MotionDiv id="barra-lateral" className="barra-lateral" layoutScroll role={abierto ? 'dialog' : undefined}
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
      <GrupoIndicadores id="barra-contextual" como="nav" aria-label="Navegación principal">
        {esMovil
          ? modulos.map((opcion) => <SeccionMovil key={opcion.id} modulo={opcion} rol={usuario.role} />)
          : elegido && (
            <section>
              <h2 className="barra-titulo barra-titulo-modulo">{titulo}</h2>
              <EnlacesModulo modulo={elegido} rol={usuario.role} />
            </section>
          )}
        {/* Cerrar sesión y los documentos legales están dentro de Configuración. */}
        <ul className="barra-pie">
          <li><EnlaceNav to="/configuracion"><Icono nombre="ajustes" />Configuración</EnlaceNav></li>
        </ul>
      </GrupoIndicadores>
    </MotionDiv>
  );
}
