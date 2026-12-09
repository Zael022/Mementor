import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { Link, useLocation } from 'react-router-dom';
const MotionDiv = m.div;

// Componente 12: menús de un mismo grupo comparten un solo contenedor flotante que cambia
// de posición, ancho, alto y radio al pasar de uno a otro, sin cerrarse y abrirse de nuevo.
const RESORTE = { type: 'spring', stiffness: 300, damping: 30, mass: 1 };
const MARGEN = 8;
const ContextoMenu = createContext(null);

const limitar = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), Math.max(minimo, maximo));

// Coloca el panel junto a su disparador sin salirse de la ventana.
function posicionar(rect, ancho, alto, lado, alineacion) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let x;
  let y;
  if (lado === 'derecha') {
    x = rect.right + MARGEN;
    if (x + ancho > vw - MARGEN) x = rect.left - ancho - MARGEN;
    y = rect.top;
  } else {
    x = alineacion === 'final' ? rect.right - ancho : rect.left;
    y = rect.bottom + MARGEN;
    if (y + alto > vh - MARGEN && rect.top - alto - MARGEN > MARGEN) y = rect.top - alto - MARGEN;
  }
  return { x: limitar(x, MARGEN, vw - ancho - MARGEN), y: limitar(y, MARGEN, vh - alto - MARGEN) };
}

const opcionesDe = (panel) => [...(panel?.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])') || [])];

/**
 * Grupo de menús desplegables relacionados.
 * menus: [{ id, etiqueta, boton, claseBoton, contenido, lado: 'abajo'|'derecha', alineacion: 'inicio'|'final', radio }]
 * «boton» y «contenido» pueden ser funciones que reciben { abierto } y { cerrar }.
 */
export function GrupoMenus({ menus, className, etiqueta, orientacion = 'horizontal' }) {
  const base = useId();
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(null);
  const [tamano, setTamano] = useState(null);
  const [posicion, setPosicion] = useState(null);
  const [desdeCerrado, setDesdeCerrado] = useState(true);
  const disparadores = useRef(new Map());
  const panel = useRef(null);
  const medida = useRef(null);
  const direccion = useRef(1);
  const enfocar = useRef(null);

  const menu = menus.find((opcion) => opcion.id === abierto);
  const idPanel = `${base}-panel`;
  const idDisparador = (id) => `${base}-${id}`;

  const abrir = useCallback((id, foco = null) => {
    setAbierto((actual) => {
      if (actual === id) return actual;
      const indices = menus.map((opcion) => opcion.id);
      direccion.current = actual === null ? 0 : Math.sign(indices.indexOf(id) - indices.indexOf(actual)) || 1;
      setDesdeCerrado(actual === null);
      if (actual === null) setTamano(null);
      return id;
    });
    // Si el foco estaba en el panel, pasa al menú nuevo para no quedar en una opción que desaparece.
    enfocar.current = foco || (panel.current?.contains(document.activeElement) ? 'primero' : null);
  }, [menus]);

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto((actual) => {
      if (devolverFoco && actual) requestAnimationFrame(() => disparadores.current.get(actual)?.focus());
      return null;
    });
  }, []);

  // Al cambiar de página el menú se cierra solo.
  useEffect(() => { setAbierto(null); }, [pathname]);

  // Mide el contenido real (listas, rejillas o submenús) para animar el tamaño del contenedor.
  useLayoutEffect(() => {
    const nodo = medida.current;
    if (!abierto || !nodo) return undefined;
    const tomar = () => setTamano({ id: abierto, ancho: Math.ceil(nodo.offsetWidth), alto: Math.ceil(nodo.offsetHeight) });
    tomar();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observador = new ResizeObserver(tomar);
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [abierto]);

  // Recalcula la posición al medir, al desplazar o al cambiar el tamaño de la ventana.
  useLayoutEffect(() => {
    if (!abierto || !tamano) { setPosicion(null); return undefined; }
    const calcular = () => {
      const disparador = disparadores.current.get(abierto);
      if (!disparador) return;
      setPosicion(posicionar(disparador.getBoundingClientRect(), tamano.ancho, tamano.alto, menu?.lado || 'abajo', menu?.alineacion || 'inicio'));
    };
    calcular();
    window.addEventListener('resize', calcular);
    window.addEventListener('scroll', calcular, true);
    return () => {
      window.removeEventListener('resize', calcular);
      window.removeEventListener('scroll', calcular, true);
    };
  }, [abierto, tamano, menu?.lado, menu?.alineacion]);

  // Clic o toque fuera del grupo: cierra sin mover el foco.
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (evento) => {
      if (panel.current?.contains(evento.target)) return;
      if ([...disparadores.current.values()].some((nodo) => nodo?.contains(evento.target))) return;
      cerrar(false);
    };
    // Escape cierra aunque el foco no esté dentro (por ejemplo, tras abrir otro menú pasando el puntero).
    const escape = (evento) => {
      if (evento.key !== 'Escape' || panel.current?.contains(evento.target)) return;
      evento.preventDefault();
      cerrar(true);
    };
    document.addEventListener('pointerdown', fuera, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', fuera, true);
      document.removeEventListener('keydown', escape);
    };
  }, [abierto, cerrar]);

  const listo = Boolean(abierto && tamano?.id === abierto && posicion);

  // Lleva el foco a la primera o última opción cuando el panel ya está en su sitio.
  useEffect(() => {
    if (!listo || !enfocar.current) return;
    const opciones = opcionesDe(panel.current);
    (enfocar.current === 'ultimo' ? opciones.at(-1) : opciones[0])?.focus({ preventScroll: true });
    enfocar.current = null;
  }, [listo, abierto]);
  useEffect(() => { if (listo && desdeCerrado) requestAnimationFrame(() => setDesdeCerrado(false)); }, [listo, desdeCerrado]);

  const vecino = (paso) => {
    const indice = menus.findIndex((opcion) => opcion.id === abierto);
    return menus[(indice + paso + menus.length) % menus.length].id;
  };

  const alTeclearPanel = (evento) => {
    const opciones = opcionesDe(panel.current);
    const actual = opciones.indexOf(document.activeElement);
    const mover = (indice) => { evento.preventDefault(); opciones[(indice + opciones.length) % opciones.length]?.focus(); };
    const siguienteMenu = orientacion === 'horizontal' ? 'ArrowRight' : null;
    const anteriorMenu = orientacion === 'horizontal' ? 'ArrowLeft' : null;
    switch (evento.key) {
      case 'ArrowDown': mover(actual + 1); break;
      case 'ArrowUp': mover(actual < 0 ? opciones.length - 1 : actual - 1); break;
      case 'Home': mover(0); break;
      case 'End': mover(opciones.length - 1); break;
      case 'Escape': evento.preventDefault(); evento.stopPropagation(); cerrar(true); break;
      case 'Tab': evento.preventDefault(); cerrar(true); break;
      default:
        if (menus.length > 1 && (evento.key === siguienteMenu || evento.key === anteriorMenu)) {
          evento.preventDefault();
          abrir(vecino(evento.key === siguienteMenu ? 1 : -1), 'primero');
        }
    }
  };

  const alTeclearDisparador = (id) => (evento) => {
    if (evento.key === 'ArrowDown' || (orientacion === 'vertical' && evento.key === 'ArrowRight')) { evento.preventDefault(); abrir(id, 'primero'); }
    if (evento.key === 'ArrowUp') { evento.preventDefault(); abrir(id, 'ultimo'); }
    if (evento.key === 'Escape' && abierto) { evento.preventDefault(); cerrar(true); }
  };

  const saltar = desdeCerrado ? { duration: 0 } : RESORTE;
  const contenido = menu && (typeof menu.contenido === 'function' ? menu.contenido({ cerrar: () => cerrar(true) }) : menu.contenido);

  return (
    <ContextoMenu.Provider value={{ cerrar }}>
      <div className={className} role={etiqueta ? 'group' : undefined} aria-label={etiqueta}>
        {menus.map((opcion) => {
          const estaAbierto = abierto === opcion.id;
          return (
            <button key={opcion.id} id={idDisparador(opcion.id)} type="button" className={opcion.claseBoton}
              ref={(nodo) => { if (nodo) disparadores.current.set(opcion.id, nodo); else disparadores.current.delete(opcion.id); }}
              aria-haspopup="menu" aria-expanded={estaAbierto} aria-controls={estaAbierto ? idPanel : undefined}
              aria-label={opcion.etiqueta} data-etiqueta={opcion.etiqueta}
              onClick={() => (estaAbierto ? cerrar(false) : abrir(opcion.id, 'primero'))}
              onKeyDown={alTeclearDisparador(opcion.id)}
              onPointerEnter={(evento) => { if (abierto && !estaAbierto && evento.pointerType === 'mouse') abrir(opcion.id); }}>
              {typeof opcion.boton === 'function' ? opcion.boton({ abierto: estaAbierto }) : opcion.boton}
            </button>
          );
        })}
      </div>
      {createPortal(
        <AnimatePresence>
          {abierto && (
            <MotionDiv key="panel" id={idPanel} ref={panel} className="menu-animado" aria-labelledby={idDisparador(abierto)}
              role="region" onKeyDown={alTeclearPanel}
              style={{ position: 'fixed', top: 0, left: 0 }}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{
                opacity: listo ? 1 : 0,
                scale: listo ? 1 : 0.96,
                x: posicion?.x ?? 0,
                y: posicion?.y ?? 0,
                width: tamano?.ancho ?? 'auto',
                height: tamano?.alto ?? 'auto',
                borderRadius: menu?.radio ?? 14,
              }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
              transition={{ x: saltar, y: saltar, width: saltar, height: saltar, borderRadius: saltar, opacity: { duration: 0.16 }, scale: { duration: 0.16 } }}>
              <div className="menu-animado-medida" ref={medida}>
                <AnimatePresence mode="popLayout" initial={false} custom={direccion.current}>
                  <MotionDiv key={abierto} className="menu-animado-contenido"
                    initial={{ opacity: 0, x: direccion.current * 18 }} animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direccion.current * -18 }} transition={{ duration: 0.18 }}>
                    {contenido}
                  </MotionDiv>
                </AnimatePresence>
              </div>
            </MotionDiv>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </ContextoMenu.Provider>
  );
}

// Lista de opciones del menú (role=menu); las opciones respetan el orden visual.
export function ListaMenu({ etiqueta, children, className = '' }) {
  return <ul role="menu" aria-label={etiqueta} className={`menu-animado-lista ${className}`}>{children}</ul>;
}

// Opción: enlace real (to) o acción (alElegir). Cierra el menú al elegirse.
export function OpcionMenu({ to, alElegir, children, peligro = false, actual = false }) {
  const { cerrar } = useContext(ContextoMenu);
  const clase = `menu-animado-opcion${peligro ? ' peligro' : ''}${actual ? ' actual' : ''}`;
  return (
    <li role="none">
      {to ? (
        <Link role="menuitem" tabIndex={-1} to={to} className={clase} aria-current={actual ? 'page' : undefined} onClick={() => cerrar(false)}>{children}</Link>
      ) : (
        <button role="menuitem" tabIndex={-1} type="button" className={clase} onClick={async () => { cerrar(true); await alElegir?.(); }}>{children}</button>
      )}
    </li>
  );
}
