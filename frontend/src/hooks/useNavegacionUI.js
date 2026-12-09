import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { prefiereMenosMovimiento } from './useMovimiento.js';

// Suscripción a una media query; en pruebas sin matchMedia devuelve false.
function suscribirConsulta(consulta) {
  return (avisar) => {
    const lista = window.matchMedia?.(consulta);
    lista?.addEventListener?.('change', avisar);
    return () => lista?.removeEventListener?.('change', avisar);
  };
}

export const ANCHO_MOVIL = '(max-width: 900px)';

// Indica si la pantalla es angosta (teléfono o tableta vertical): ahí la navegación es un cajón.
export function usePantallaAngosta() {
  return useSyncExternalStore(
    suscribirConsulta(ANCHO_MOVIL),
    () => Boolean(window.matchMedia?.(ANCHO_MOVIL).matches),
    () => false,
  );
}

// Menos movimiento si lo pide el sistema o la cuenta (atributo data-movimiento que pone preferencias.js).
function suscribirMovimiento(avisar) {
  const quitarConsulta = suscribirConsulta('(prefers-reduced-motion: reduce)')(avisar);
  const observador = typeof MutationObserver === 'undefined' ? null : new MutationObserver(avisar);
  observador?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-movimiento'] });
  return () => { quitarConsulta(); observador?.disconnect(); };
}
export function useMenosMovimiento() {
  return useSyncExternalStore(suscribirMovimiento, prefiereMenosMovimiento, () => false);
}

// Estado de la navegación de escritorio: «completa» (módulos + panel), «compacta» (solo módulos) u «oculta».
const ESTADOS = ['completa', 'compacta', 'oculta'];
const claveDe = (usuarioId) => `mentor:navegacion:${usuarioId}`;

function leer(usuarioId) {
  try {
    const guardado = JSON.parse(localStorage.getItem(claveDe(usuarioId)) || 'null');
    if (guardado && ESTADOS.includes(guardado.estado)) return { estado: guardado.estado, visible: ESTADOS.slice(0, 2).includes(guardado.visible) ? guardado.visible : 'completa' };
  } catch { /* preferencia dañada: se usa la de fábrica */ }
  return { estado: 'completa', visible: 'completa' };
}

// Preferencia por persona en este navegador: no afecta a otras cuentas que usen el mismo equipo.
export function usePreferenciaNavegacion(usuarioId) {
  const [preferencia, setPreferencia] = useState(() => leer(usuarioId));
  useEffect(() => { setPreferencia(leer(usuarioId)); }, [usuarioId]);

  const guardar = useCallback((siguiente) => {
    setPreferencia(siguiente);
    try { localStorage.setItem(claveDe(usuarioId), JSON.stringify(siguiente)); } catch { /* almacenamiento lleno o bloqueado */ }
  }, [usuarioId]);

  // Ocultar recuerda cómo estaba para volver igual; plegar alterna entre completa y compacta.
  const alternarOculta = useCallback(() => {
    guardar(preferencia.estado === 'oculta'
      ? { estado: preferencia.visible, visible: preferencia.visible }
      : { estado: 'oculta', visible: preferencia.estado });
  }, [guardar, preferencia]);
  const alternarCompacta = useCallback(() => {
    const estado = preferencia.estado === 'compacta' ? 'completa' : 'compacta';
    guardar({ estado, visible: estado });
  }, [guardar, preferencia]);

  return { estado: preferencia.estado, alternarOculta, alternarCompacta };
}
