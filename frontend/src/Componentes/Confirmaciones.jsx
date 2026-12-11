import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import VentanaEmergente from './VentanaEmergente.jsx';
import { registrarConfirmacion } from '../services/confirmacion.js';
import './Confirmaciones.css';

const Orbi = lazy(() => import('./Orbi.jsx'));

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
  useEffect(() => {
    const retirar = registrarConfirmacion(abrir);
    return () => { retirar(); pendiente.current?.(false); pendiente.current = null; };
  }, [abrir]);
  return <>{children}{mensaje && <VentanaEmergente titulo="Confirmar acción" className="confirmacion-nube" mostrarCerrar={false} alCerrar={() => responder(false)}>
    <div className="confirmacion-orbi" aria-hidden="true"><Suspense fallback={null}><Orbi estado="pensando" ancho={110} parpadeo={false} /></Suspense><span>?</span></div>
    <p>{mensaje}</p>
    <div className="acciones">
      <button type="button" className="boton secundario" autoFocus onClick={() => responder(false)}>Cancelar</button>
      <button type="button" className="boton peligro" onClick={() => responder(true)}>Aceptar</button>
    </div>
  </VentanaEmergente>}</>;
}
