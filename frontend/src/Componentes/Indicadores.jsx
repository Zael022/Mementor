import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { LayoutGroup, m } from 'motion/react';
const MotionSpan = m.span;

// Resorte acordado para los indicadores de navegación (componentes 02 y 03).
export const RESORTE_NAVEGACION = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 };

const Contexto = createContext(null);

// Grupo de opciones con dos indicadores compartidos e independientes:
// uno sigue al puntero o al foco y se desvanece al salir; el otro marca la página actual.
export function GrupoIndicadores({ id, como = 'div', children, onPointerLeave, onBlur, ...resto }) {
  const Elemento = como;
  const [puntero, setPuntero] = useState({ clave: null, visible: false, desde: false });
  const visible = useRef(false);

  const senalar = useCallback((clave) => {
    setPuntero((anterior) => (anterior.clave === clave && anterior.visible ? anterior : { clave, visible: true, desde: visible.current }));
    visible.current = true;
  }, []);
  const soltar = useCallback(() => {
    visible.current = false;
    setPuntero((anterior) => (anterior.visible ? { ...anterior, visible: false } : anterior));
  }, []);
  const valor = useMemo(() => ({ puntero, senalar }), [puntero, senalar]);

  return (
    <Contexto.Provider value={valor}>
      <LayoutGroup id={id}>
        <Elemento {...resto}
          onPointerLeave={(evento) => { soltar(); onPointerLeave?.(evento); }}
          onBlur={(evento) => { if (!evento.currentTarget.contains(evento.relatedTarget)) soltar(); onBlur?.(evento); }}>
          {children}
        </Elemento>
      </LayoutGroup>
    </Contexto.Provider>
  );
}

// Eventos que mueven el indicador de puntero hasta esta opción.
export function useSenalar(clave) {
  const contexto = useContext(Contexto);
  return useMemo(() => (contexto ? {
    onPointerEnter: () => contexto.senalar(clave),
    onFocus: () => contexto.senalar(clave),
  } : {}), [contexto, clave]);
}

// Capas decorativas de una opción: van detrás del texto y comparten layoutId dentro del grupo.
export function MarcasIndicador({ clave, activo }) {
  const contexto = useContext(Contexto);
  const puntero = contexto?.puntero;
  return (
    <>
      {puntero?.clave === clave && (
        <MotionSpan layoutId="indicador-puntero" className="indicador-puntero" aria-hidden="true"
          initial={{ opacity: puntero.desde ? 1 : 0 }} animate={{ opacity: puntero.visible ? 1 : 0 }}
          transition={{ ...RESORTE_NAVEGACION, opacity: { duration: 0.18 } }} />
      )}
      {activo && <MotionSpan layoutId="indicador-activo" className="indicador-activo" aria-hidden="true" transition={RESORTE_NAVEGACION} />}
    </>
  );
}
