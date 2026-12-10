import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import Icono from './Iconos.jsx';

// Retroceso y avance reales del navegador (componente 13): usan el historial de React Router, sin pila inventada.
// React Router guarda la posición en history.state.idx; el tope alcanzado se recuerda en la pestaña.
const CLAVE = 'mentor:historial-tope';

function posicionActual() {
  return Number(window.history.state?.idx) || 0;
}

export default function BotonesHistorial() {
  const navegar = useNavigate();
  const tipo = useNavigationType();
  const { key } = useLocation();
  const [estado, setEstado] = useState(() => ({ posicion: posicionActual(), tope: posicionActual() }));

  useEffect(() => {
    const posicion = posicionActual();
    let tope = Number(sessionStorage.getItem(CLAVE)) || 0;
    // Una página nueva borra lo que había «adelante», igual que el navegador.
    tope = tipo === 'PUSH' ? posicion : Math.max(tope, posicion);
    try { sessionStorage.setItem(CLAVE, String(tope)); } catch { /* sin almacenamiento de sesión */ }
    setEstado({ posicion, tope });
  }, [key, tipo]);

  return (
    <div className="botones-historial">
      <button type="button" className="boton-icono" aria-label="Atrás" title="Atrás" disabled={estado.posicion <= 0} onClick={() => navegar(-1)}>
        <Icono nombre="atras" />
      </button>
      <button type="button" className="boton-icono" aria-label="Adelante" title="Adelante" disabled={estado.posicion >= estado.tope} onClick={() => navegar(1)}>
        <Icono nombre="adelante" />
      </button>
    </div>
  );
}
