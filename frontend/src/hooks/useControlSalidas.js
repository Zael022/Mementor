import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

// Control de salida de pestaña durante un examen (Parte H). El navegador solo informa;
// el servidor decide con su propia hora si la salida cuenta y qué consecuencia tiene.
// Detecta: pestaña oculta, ventana sin foco y (si el docente lo pidió) salir de la pantalla completa.
// Sin cámara, capturas ni registro de teclas. La pérdida de conexión se informa aparte y no penaliza.
const LATIDO_MS = 15000;

const nuevoId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function useControlSalidas({ intentoId, activo, pantallaCompleta, obtenerRespuestas, alFinalizar }) {
  const [estado, setEstado] = useState(null);
  const [aviso, setAviso] = useState(null);
  const fuera = useRef(null); // { inicio, tipo }
  const sinRed = useRef(null); // inicio de la pérdida de conexión
  const respuestas = useRef(obtenerRespuestas);
  respuestas.current = obtenerRespuestas;
  const finalizar = useRef(alFinalizar);
  finalizar.current = alFinalizar;

  const procesar = useCallback((datos) => {
    if (!datos) return;
    setEstado(datos);
    if (datos.counted && datos.message) setAviso({ mensaje: datos.message, consecuencia: datos.consequence });
    if (datos.status === 'submitted') finalizar.current?.(datos);
  }, []);

  const informar = useCallback(async (kind, durationMs) => {
    try {
      const respuesta = await api.post(`/attempts/${intentoId}/exits`, { eventId: nuevoId(), kind, durationMs: Math.round(durationMs), answers: respuestas.current() });
      procesar(respuesta.data);
    } catch {
      // Si no se pudo informar (por ejemplo, sin red), el siguiente latido lo trata como pérdida de conexión.
    }
  }, [intentoId, procesar]);

  useEffect(() => {
    if (!intentoId) return undefined;
    let vivo = true;
    // Primer latido al abrir (o recargar) la página: si hubo un hueco largo, el servidor lo cuenta.
    api.post(`/attempts/${intentoId}/beat`, { fresh: true }).then((respuesta) => vivo && procesar(respuesta.data)).catch(() => {});
    const latir = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      api.post(`/attempts/${intentoId}/beat`, { answers: respuestas.current() }).then((respuesta) => vivo && procesar(respuesta.data)).catch(() => {});
    };
    const reloj = setInterval(latir, LATIDO_MS);
    return () => { vivo = false; clearInterval(reloj); };
  }, [intentoId, procesar]);

  useEffect(() => {
    if (!intentoId || !activo) return undefined;
    const salir = (tipo) => {
      if (!navigator.onLine) return;
      if (!fuera.current) fuera.current = { inicio: performance.now(), tipo };
      else if (tipo === 'hidden') fuera.current.tipo = 'hidden';
    };
    const volver = () => {
      if (!fuera.current || document.visibilityState !== 'visible' || !document.hasFocus()) return;
      const { inicio, tipo } = fuera.current;
      fuera.current = null;
      informar(tipo, performance.now() - inicio);
    };
    const visibilidad = () => (document.visibilityState === 'hidden' ? salir('hidden') : volver());
    const desenfoque = () => salir('blur');
    const pantalla = () => { if (pantallaCompleta && !document.fullscreenElement) salir('fullscreen'); else volver(); };
    const desconectado = () => { sinRed.current = performance.now(); };
    const conectado = () => {
      if (sinRed.current == null) return;
      const duracion = performance.now() - sinRed.current;
      sinRed.current = null;
      informar('offline', duracion);
    };
    document.addEventListener('visibilitychange', visibilidad);
    window.addEventListener('blur', desenfoque);
    window.addEventListener('focus', volver);
    document.addEventListener('fullscreenchange', pantalla);
    window.addEventListener('offline', desconectado);
    window.addEventListener('online', conectado);
    return () => {
      document.removeEventListener('visibilitychange', visibilidad);
      window.removeEventListener('blur', desenfoque);
      window.removeEventListener('focus', volver);
      document.removeEventListener('fullscreenchange', pantalla);
      window.removeEventListener('offline', desconectado);
      window.removeEventListener('online', conectado);
    };
  }, [intentoId, activo, pantallaCompleta, informar]);

  return { estado, aviso, cerrarAviso: () => setAviso(null) };
}
