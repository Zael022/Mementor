import { useEffect } from 'react';
import { useSesion } from '../context/SesionContext.jsx';
import { api } from '../services/api.js';

// Tiempo activo (Parte B): solo cuenta con la pestaña visible y con interacción en los últimos 2 minutos.
// No se registra qué se tocó ni dónde: solo segundos. Tocar a las mascotas no cuenta como actividad.
export const INACTIVIDAD_MS = 2 * 60 * 1000;
const LATIDO_S = 60;
const IGNORAR = '.pausa-paseante-capa, [data-mascota]';

const nuevoId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function useLatidoActividad(cursoId, leccionId = null) {
  const { usuario } = useSesion();
  const activo = usuario?.role === 'student' && Boolean(cursoId);

  useEffect(() => {
    if (!activo) return undefined;
    let ultimaInteraccion = Date.now();
    let acumulado = 0;
    const enviar = () => {
      if (acumulado < 1) return;
      const segundos = Math.min(LATIDO_S, acumulado);
      acumulado = 0;
      api.post('/activity/heartbeat', { courseId: Number(cursoId), ...(leccionId ? { lessonId: Number(leccionId) } : {}), seconds: segundos, beatId: nuevoId() }).catch(() => {});
    };
    const interaccion = (evento) => {
      if (evento.target?.closest?.(IGNORAR)) return;
      ultimaInteraccion = Date.now();
    };
    const tic = setInterval(() => {
      const visible = document.visibilityState === 'visible';
      if (visible && Date.now() - ultimaInteraccion < INACTIVIDAD_MS) acumulado += 1;
      if (acumulado >= LATIDO_S) enviar();
    }, 1000);
    const alOcultar = () => { if (document.visibilityState === 'hidden' && acumulado >= 5) enviar(); };
    const eventos = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'];
    for (const nombre of eventos) document.addEventListener(nombre, interaccion, { passive: true, capture: true });
    document.addEventListener('visibilitychange', alOcultar);
    return () => {
      clearInterval(tic);
      for (const nombre of eventos) document.removeEventListener(nombre, interaccion, { capture: true });
      document.removeEventListener('visibilitychange', alOcultar);
      if (acumulado >= 5) enviar();
    };
  }, [activo, cursoId, leccionId]);
}
