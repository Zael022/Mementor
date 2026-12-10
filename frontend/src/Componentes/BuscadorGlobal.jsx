import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { useSesion } from '../context/SesionContext.jsx';
import { api } from '../services/api.js';
import { NOMBRE_TIPO, terminosDe } from '../utils/busqueda.js';
import { rutaDeCurso } from '../utils/cursos.js';
import { enlaceElemento } from '../utils/enlacesCurso.js';
import { modulosDeRol } from '../utils/navegacion.js';
import { useMenosMovimiento } from '../hooks/useNavegacionUI.js';
import Icono from './Iconos.jsx';
import './BuscadorGlobal.css';

const MotionDiv = m.div;
const MotionLi = m.li;
const MotionSpan = m.span;
const ESPERA_MS = 200;
const RESORTE = { type: 'spring', stiffness: 300, damping: 30 };
const esMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
export const ATAJO_BUSCAR = esMac ? '⌘ K' : 'Ctrl K';

const normal = (texto) => terminosDe(texto).join(' ');

// Acciones rápidas reales: las páginas que el rol puede abrir, agrupadas por su módulo.
export function accionesDeRol(rol) {
  const acciones = modulosDeRol(rol).flatMap((modulo) => modulo.enlaces.map((enlace) => ({
    id: `ir-${enlace.to}`, to: enlace.to, nombre: enlace.texto, icono: enlace.icono,
    categoria: modulo.texto, descripcion: `Ir a ${enlace.texto.toLowerCase()}`,
  })));
  acciones.push({ id: 'ir-/configuracion', to: '/configuracion', nombre: 'Configuración', icono: 'ajustes', categoria: 'Cuenta', descripcion: 'Perfil, apariencia, privacidad y sesión' });
  // Sin duplicados (algunas páginas aparecen en dos módulos).
  return [...new Map(acciones.map((accion) => [accion.to, accion])).values()];
}

function filtrarAcciones(acciones, consulta) {
  const terminos = terminosDe(consulta);
  if (!terminos.length) return acciones.slice(0, 8);
  return acciones.filter((accion) => {
    const texto = normal(`${accion.nombre} ${accion.descripcion} ${accion.categoria}`);
    return terminos.every((termino) => texto.includes(termino));
  });
}

/**
 * Buscador global de la cabecera (componentes 07 y 08): botón redondo que se expande, menú de acciones
 * con la consulta vacía y resultados reales de /search (solo cursos y contenido que la persona ya puede ver).
 */
export default function BuscadorGlobal() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const menosMovimiento = useMenosMovimiento();
  const base = useId();
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [filtro, setFiltro] = useState('');
  const [remoto, setRemoto] = useState({ estado: 'inactivo', cursos: [], elementos: [] });
  const [activo, setActivo] = useState(0);
  const [reintento, setReintento] = useState(0);
  const [ancho, setAncho] = useState(320);
  const contenedor = useRef(null);
  const campo = useRef(null);
  const disparador = useRef(null);

  const acciones = useMemo(() => accionesDeRol(usuario.role), [usuario.role]);

  // Retraso de 200 ms para filtrar; la consulta remota se cancela si llega otra.
  useEffect(() => {
    const espera = setTimeout(() => setFiltro(consulta), ESPERA_MS);
    return () => clearTimeout(espera);
  }, [consulta]);

  useEffect(() => {
    if (!abierto || !terminosDe(filtro).length) { setRemoto({ estado: 'inactivo', cursos: [], elementos: [] }); return undefined; }
    const control = new AbortController();
    setRemoto((previo) => ({ ...previo, estado: 'cargando' }));
    api.get(`/search?q=${encodeURIComponent(filtro.trim().slice(0, 100))}`, { signal: control.signal })
      .then(({ data }) => setRemoto({ estado: 'listo', cursos: data.courses || [], elementos: data.items || [] }))
      .catch((error) => { if (error?.name !== 'AbortError' && !control.signal.aborted) setRemoto({ estado: 'error', cursos: [], elementos: [] }); });
    return () => control.abort();
  }, [abierto, filtro, reintento]);

  // Opciones visibles en orden: acciones, cursos y contenido.
  const opciones = useMemo(() => {
    const lista = filtrarAcciones(acciones, filtro).map((accion) => ({ ...accion, grupo: 'Acciones' }));
    for (const curso of remoto.cursos) {
      lista.push({ id: `curso-${curso.id}`, to: rutaDeCurso(usuario.role, curso.id), nombre: curso.title, icono: 'pizarra', categoria: 'Curso', descripcion: curso.code ? `Código ${curso.code}` : 'Abrir la clase', grupo: 'Cursos' });
    }
    for (const item of remoto.elementos) {
      lista.push({
        id: `${item.type}-${item.id}`, to: enlaceElemento(item, usuario.role), nombre: item.title, icono: 'libro',
        categoria: NOMBRE_TIPO[item.type] || 'Contenido', descripcion: `${item.courseTitle || 'Curso'}${item.draft ? ' · borrador' : ''}`, grupo: 'En tus cursos',
      });
    }
    return lista;
  }, [acciones, filtro, remoto, usuario.role]);

  useEffect(() => { setActivo(0); }, [filtro, remoto.estado]);

  // Unos 320–360 px, limitados por la ventana.
  const abrir = useCallback(() => {
    setAncho(Math.min(360, window.innerWidth - 16));
    setAbierto(true);
  }, []);
  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false);
    setConsulta('');
    setFiltro('');
    if (devolverFoco) requestAnimationFrame(() => disparador.current?.focus());
  }, []);

  // Ctrl+K / Cmd+K abre o cierra desde cualquier página (no lo usa otro control de la aplicación).
  useEffect(() => {
    const atajo = (evento) => {
      if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && evento.key.toLowerCase() === 'k') {
        evento.preventDefault();
        if (abierto) cerrar(); else abrir();
      }
    };
    document.addEventListener('keydown', atajo);
    return () => document.removeEventListener('keydown', atajo);
  }, [abierto, abrir, cerrar]);

  // Cierre al tocar fuera: con el evento del puntero, no con un temporizador al perder el foco.
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (evento) => { if (!contenedor.current?.contains(evento.target)) cerrar(false); };
    document.addEventListener('pointerdown', fuera, true);
    return () => document.removeEventListener('pointerdown', fuera, true);
  }, [abierto, cerrar]);

  useEffect(() => { if (abierto) campo.current?.focus(); }, [abierto]);

  const elegir = (opcion) => {
    if (!opcion) return;
    cerrar(false);
    navegar(opcion.to);
  };

  const alTeclear = (evento) => {
    if (evento.key === 'ArrowDown') { evento.preventDefault(); setActivo((indice) => (opciones.length ? (indice + 1) % opciones.length : 0)); }
    if (evento.key === 'ArrowUp') { evento.preventDefault(); setActivo((indice) => (opciones.length ? (indice - 1 + opciones.length) % opciones.length : 0)); }
    if (evento.key === 'Home') { evento.preventDefault(); setActivo(0); }
    if (evento.key === 'End') { evento.preventDefault(); setActivo(Math.max(0, opciones.length - 1)); }
    if (evento.key === 'Escape') { evento.preventDefault(); evento.stopPropagation(); cerrar(); }
  };

  const idLista = `${base}-lista`;
  const idOpcion = (indice) => `${base}-opcion-${indice}`;
  const hayTexto = consulta.trim().length > 0;
  const actual = opciones[activo];
  const pendiente = consulta !== filtro || remoto.estado === 'cargando';
  let grupoAnterior = null;

  return (
    <div className={`buscador-global ${abierto ? 'abierto' : ''}`} ref={contenedor}>
      {!abierto && (
        <button ref={disparador} type="button" className="buscador-global-boton" onClick={abrir}
          aria-label={`Buscar (${ATAJO_BUSCAR})`} aria-keyshortcuts={esMac ? 'Meta+K' : 'Control+K'} title={`Buscar (${ATAJO_BUSCAR})`}>
          <Icono nombre="buscar" />
        </button>
      )}
      <AnimatePresence>
        {abierto && (
          <MotionDiv key="dock" className="buscador-global-dock" role="search"
            initial={menosMovimiento ? false : { width: 48, opacity: 0.6, scale: 0.96 }}
            animate={{ width: ancho, opacity: 1, scale: 1 }}
            exit={menosMovimiento ? { opacity: 0 } : { width: 48, opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
            transition={RESORTE}>
            <form className="buscador-global-forma" onSubmit={(evento) => { evento.preventDefault(); elegir(actual); }}>
              <Icono nombre="buscar" className="buscador-global-lupa" />
              <input ref={campo} type="search" className="buscador-global-campo" value={consulta} maxLength={100}
                onChange={(evento) => setConsulta(evento.target.value)} onKeyDown={alTeclear}
                placeholder="Busca páginas, cursos o contenido" aria-label="Buscar en MENTOR IA"
                role="combobox" aria-expanded="true" aria-controls={idLista} aria-autocomplete="list"
                aria-activedescendant={actual ? idOpcion(activo) : undefined} autoComplete="off" />
              <AnimatePresence mode="wait" initial={false}>
                {hayTexto ? (
                  <MotionSpan key="enviar" initial={{ opacity: 0, rotate: -45 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, rotate: 45 }} transition={{ duration: 0.15 }}>
                    {/* Enviar abre la opción resaltada (la primera si no se movió la selección). */}
                    <button type="submit" className="buscador-global-accion" disabled={!actual} aria-label={actual ? `Abrir «${actual.nombre}»` : 'Sin resultados para abrir'}>
                      <Icono nombre="enviar" />
                    </button>
                  </MotionSpan>
                ) : (
                  <MotionSpan key="atajo" className="buscador-global-atajo" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{ATAJO_BUSCAR}</MotionSpan>
                )}
              </AnimatePresence>
              <button type="button" className="buscador-global-accion" onClick={() => cerrar()} aria-label="Cerrar la búsqueda">
                <Icono nombre="cerrar" />
              </button>
            </form>
            <MotionDiv className="buscador-global-menu" initial={menosMovimiento ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
              <ul id={idLista} role="listbox" aria-label="Acciones y resultados" className="buscador-global-lista">
                {opciones.map((opcion, indice) => {
                  const cabecera = opcion.grupo !== grupoAnterior ? opcion.grupo : null;
                  grupoAnterior = opcion.grupo;
                  return (
                    <MotionLi key={opcion.id} id={idOpcion(indice)} role="option" aria-selected={indice === activo}
                      className={`buscador-global-opcion ${indice === activo ? 'activa' : ''}`}
                      data-grupo={cabecera || undefined}
                      initial={menosMovimiento ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: menosMovimiento ? 0 : Math.min(indice, 6) * 0.1 }} layout={menosMovimiento ? false : 'position'}
                      onPointerMove={() => setActivo(indice)} onPointerDown={(evento) => evento.preventDefault()} onClick={() => elegir(opcion)}>
                      <span className="buscador-global-icono"><Icono nombre={opcion.icono} /></span>
                      <span className="buscador-global-texto">
                        <strong>{opcion.nombre}</strong>
                        <span>{opcion.descripcion}</span>
                      </span>
                      <span className="buscador-global-categoria">{opcion.categoria}</span>
                    </MotionLi>
                  );
                })}
              </ul>
              <p className="buscador-global-estado" role="status" aria-live="polite">
                {pendiente && hayTexto ? 'Buscando…'
                  : remoto.estado === 'error' ? <>No se pudo buscar en tus cursos. <button type="button" className="enlace-boton" onClick={() => setReintento((valor) => valor + 1)}>Reintentar</button></>
                    : hayTexto && opciones.length === 0 ? `Sin resultados para «${consulta.trim()}».`
                      : hayTexto ? `${opciones.length} ${opciones.length === 1 ? 'resultado' : 'resultados'}. Flechas para moverte, Enter para abrir.`
                        : 'Accesos rápidos. Escribe para buscar en tus cursos.'}
              </p>
            </MotionDiv>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
}
