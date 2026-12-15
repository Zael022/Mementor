import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import VentanaEmergente from './VentanaEmergente.jsx';
import { registrarConfirmacion, registrarDespedida } from '../services/confirmacion.js';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import './Confirmaciones.css';

const Orbi = lazy(() => import('./Orbi.jsx'));
// Cuánto dura la despedida antes de ir al inicio de sesión; con «Menos movimiento», solo un instante quieto.
const DESPEDIDA_MS = 1500;
const DESPEDIDA_QUIETA_MS = 700;
const SALIDA_MS = 320;

// Orbi saluda y la pantalla se desvanece mientras se cierra la sesión.
function Despedida({ nombre, saliendo }) {
  return (
    <div className={`despedida-capa${saliendo ? ' saliendo' : ''}`} role="status" aria-live="polite">
      <div className="despedida-tarjeta">
        <div className="despedida-orbi" aria-hidden="true"><Suspense fallback={null}><Orbi estado="saludo" animacion={1} ancho={128} parpadeo={false} /></Suspense></div>
        <p className="despedida-titulo">¡Hasta pronto{nombre ? `, ${nombre}` : ''}!</p>
        <p className="tenue">Cerrando tu sesión…</p>
      </div>
    </div>
  );
}

export default function Confirmaciones({ children }) {
  const [mensaje, setMensaje] = useState(null);
  const pendiente = useRef(null);
  const abrir = useCallback((texto) => new Promise((resolver) => {
    if (pendiente.current) { resolver(false); return; }
    pendiente.current = resolver;
    setMensaje(texto);
  }), []);
  const responder = (aceptar) => {
    const resolver = pendiente.current;
    pendiente.current = null;
    setMensaje(null);
    resolver?.(aceptar);
  };
  const [despedida, setDespedida] = useState(null);
  // Se resuelve al terminar el saludo; la capa sigue un momento más para desvanecerse sobre la página siguiente.
  const despedir = useCallback((nombre) => new Promise((resolver) => {
    const quieta = prefiereMenosMovimiento();
    setDespedida({ nombre, saliendo: false });
    setTimeout(() => {
      resolver();
      setDespedida((actual) => actual && { ...actual, saliendo: true });
      setTimeout(() => setDespedida(null), quieta ? 0 : SALIDA_MS);
    }, quieta ? DESPEDIDA_QUIETA_MS : DESPEDIDA_MS);
  }), []);
  useEffect(() => registrarDespedida(despedir), [despedir]);
  useEffect(() => {
    const retirar = registrarConfirmacion(abrir);
    return () => { retirar(); pendiente.current?.(false); pendiente.current = null; };
  }, [abrir]);
  return <>{children}{despedida && <Despedida {...despedida} />}{mensaje && <VentanaEmergente titulo="Confirmar acción" className="confirmacion-nube" mostrarCerrar={false} alCerrar={() => responder(false)}>
    <div className="confirmacion-orbi" aria-hidden="true"><Suspense fallback={null}><Orbi estado="pensando" ancho={110} animacion={1} parpadeo={false} /></Suspense><span>?</span></div>
    <p>{mensaje}</p>
    <div className="acciones">
      <button type="button" className="boton secundario" autoFocus onClick={() => responder(false)}>Cancelar</button>
      <button type="button" className="boton peligro" onClick={() => responder(true)}>Aceptar</button>
    </div>
  </VentanaEmergente>}</>;
}
