import { useCallback, useEffect, useRef, useState } from 'react';
import { useSesion } from '../context/SesionContext.jsx';
import { api } from '../services/api.js';

// Fase 5a (23): estado del recorrido de bienvenida guardado en el servidor (sirve en cualquier dispositivo).
// Se abre solo una vez en cuentas nuevas; en pausa espera a que la persona lo retome.
export function useBienvenida(listo) {
  const { usuario } = useSesion();
  const [estado, setEstado] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const ultimoPaso = useRef(0);
  const esAprendiz = usuario?.role === 'learner';

  useEffect(() => {
    if (!esAprendiz) return undefined;
    let vigente = true;
    api.get('/me/onboarding').then(({ data }) => {
      if (!vigente) return;
      setEstado(data);
      ultimoPaso.current = data.step ?? 0;
    }).catch(() => { /* sin estado no se abre solo: la página sigue funcionando */ });
    return () => { vigente = false; };
  }, [esAprendiz]);

  useEffect(() => {
    if (listo && estado?.autoStart) setAbierto(true);
  }, [listo, estado?.autoStart]);

  const guardar = useCallback(async (status, step) => {
    try {
      const { data } = await api.put('/me/onboarding', { status, step });
      setEstado(data);
    } catch { /* si falla, el recorrido se ofrecerá de nuevo; no interrumpe a la persona */ }
  }, []);

  // Cada avance queda guardado para retomarlo en otro dispositivo.
  const alCambiarPaso = useCallback((paso) => {
    if (paso === ultimoPaso.current) return;
    ultimoPaso.current = paso;
    guardar('in_progress', paso);
  }, [guardar]);
  const cerrarCon = (status) => (paso) => { setAbierto(false); guardar(status, paso ?? ultimoPaso.current); };

  return {
    estado, abierto, indiceInicial: estado?.step ?? 0,
    retomar: () => setAbierto(true),
    alCambiarPaso,
    alPausar: cerrarCon('paused'),
    alSaltar: cerrarCon('skipped'),
    alTerminar: cerrarCon('completed'),
  };
}
