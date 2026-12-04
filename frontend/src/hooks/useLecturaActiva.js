import { useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api.js';

// Tiempo de lectura activa (Parte G, pedido por Rossman): solo cuenta si la pestaña está visible
// y la persona cambió de página o se desplazó en los últimos 2 minutos. Va aparte de la dedicación.
const LATIDO_MS = 60000;
const VENTANA_MS = 120000;
const nuevoId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function useLecturaActiva({ libroId, activo }) {
  const ultima = useRef(0);
  const anterior = useRef(Date.now());
  const registrar = useCallback(() => { ultima.current = Date.now(); }, []);

  useEffect(() => {
    if (!activo || !libroId) return undefined;
    anterior.current = Date.now();
    const reloj = setInterval(() => {
      const ahora = Date.now();
      const segundos = Math.min(60, Math.round((ahora - anterior.current) / 1000));
      anterior.current = ahora;
      const reciente = ahora - ultima.current < VENTANA_MS;
      if (!reciente || document.visibilityState !== 'visible' || !navigator.onLine || segundos < 1) return;
      api.post('/library/reading/beat', { bookId: Number(libroId), seconds: segundos, beatId: nuevoId() }).catch(() => {});
    }, LATIDO_MS);
    return () => clearInterval(reloj);
  }, [libroId, activo]);

  return registrar;
}
