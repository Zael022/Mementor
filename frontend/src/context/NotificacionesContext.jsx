import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';

const Contexto = createContext(null);
const claveDe = (usuario) => `mentor.notificaciones.v1.${usuario.id}`;
function leerEstado(clave) {
  try {
    const valor = JSON.parse(localStorage.getItem(clave) || '{}');
    return { leidas: Array.isArray(valor.leidas) ? valor.leidas.filter((x) => typeof x === 'string').slice(-500) : [], ocultas: Array.isArray(valor.ocultas) ? valor.ocultas.filter((x) => typeof x === 'string').slice(-500) : [] };
  } catch { return { leidas: [], ocultas: [] }; }
}

export function NotificacionesProvider({ usuario, children }) {
  const clave = claveDe(usuario);
  const [estado, setEstado] = useState(() => ({ ...leerEstado(clave), guardado: true }));
  const estadoActual = useRef(estado);
  const [avisos, setAvisos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let activo = true;
    let consultando = false;
    const controller = new AbortController();
    async function cargar() {
      if (document.hidden || consultando) return;
      consultando = true;
      try {
        const respuesta = await api.get('/me/notifications', { signal: controller.signal });
        if (activo) { setAvisos(Array.isArray(respuesta.data) ? respuesta.data : []); setError(false); }
      } catch (fallo) { if (activo && fallo.name !== 'AbortError') setError(true); }
      finally { consultando = false; if (activo) setCargando(false); }
    }
    function alCambiarVisibilidad() { if (!document.hidden) cargar(); }
    cargar();
    const intervalo = window.setInterval(cargar, 60000);
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => { activo = false; controller.abort(); window.clearInterval(intervalo); document.removeEventListener('visibilitychange', alCambiarVisibilidad); };
  }, []);

  const actualizar = useCallback((cambio) => {
    const nuevo = cambio(estadoActual.current);
    try { localStorage.setItem(clave, JSON.stringify({ leidas: nuevo.leidas, ocultas: nuevo.ocultas })); nuevo.guardado = true; }
    catch { nuevo.guardado = false; }
    estadoActual.current = nuevo;
    setEstado(nuevo);
  }, [clave]);
  const visibles = useMemo(() => avisos.filter((aviso) => !estado.ocultas.includes(aviso.id)).map((aviso) => ({ ...aviso, leida: estado.leidas.includes(aviso.id) })), [avisos, estado]);
  const pendientes = visibles.filter((aviso) => !aviso.leida).length;
  const marcar = (id, leida) => actualizar((actual) => ({ ...actual, leidas: (leida ? [...new Set([...actual.leidas, id])] : actual.leidas.filter((item) => item !== id)).slice(-500) }));
  const marcarTodas = () => actualizar((actual) => ({ ...actual, leidas: [...new Set([...actual.leidas, ...visibles.map((aviso) => aviso.id)])].slice(-500) }));
  const ocultar = (id) => actualizar((actual) => ({ ...actual, ocultas: [...new Set([...actual.ocultas, id])].slice(-500) }));
  const restaurar = (id) => actualizar((actual) => ({ ...actual, ocultas: actual.ocultas.filter((item) => item !== id) }));
  return <Contexto.Provider value={{ visibles, pendientes, cargando, error, guardado: estado.guardado, marcar, marcarTodas, ocultar, restaurar }}>{children}</Contexto.Provider>;
}

export function useNotificaciones() { return useContext(Contexto); }
