import { useEffect, useRef, useState } from 'react';
import { LazyMotion, domAnimation, m } from 'motion/react';
import Icono from '../Iconos.jsx';
import { prefiereMenosMovimiento } from '../../hooks/useMovimiento.js';
import './InicioSesionAnimado.css';

const MotionDiv = m.div;
const MotionSpan = m.span;

// Piezas del inicio de sesión animado (adaptado de «modern animated sign in» a JSX y CSS propio):
// revelado en cascada, ondas y órbitas decorativas.

// Revela su contenido con una franja que se desliza; «orden» escalona la entrada. Sin movimiento, se muestra tal cual.
export function RevelarCaja({ children, orden = 0, ancho = '100%', className = '' }) {
  const [quieto] = useState(prefiereMenosMovimiento);
  const [terminado, setTerminado] = useState(false);
  if (quieto) return <div className={className} style={{ width: ancho }}>{children}</div>;
  const retraso = 0.12 + orden * 0.07;
  return (
    <LazyMotion features={domAnimation}>
    <div className={`revelar-caja ${className}`} style={{ width: ancho }}>
      <MotionDiv initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: retraso + 0.15 }}>
        {children}
      </MotionDiv>
      {/* La franja desaparece del DOM al terminar para no tapar clics ni el foco. */}
      {!terminado && (
        <MotionSpan className="revelar-caja-franja" aria-hidden="true" initial={{ left: 0 }} animate={{ left: '100%' }}
          transition={{ duration: 0.35, delay: retraso, ease: 'easeIn' }} onAnimationComplete={() => setTerminado(true)} />
      )}
    </div>
    </LazyMotion>
  );
}

// Círculos concéntricos que laten suavemente detrás de la escena.
export function Ondas({ tamano = 140, cantidad = 8, opacidad = 0.22 }) {
  return (
    <div className="ondas" aria-hidden="true">
      {Array.from({ length: cantidad }, (_, i) => (
        <span key={i} className={`onda ${i === cantidad - 1 ? 'onda-punteada' : ''}`}
          style={{ width: tamano + i * 80, height: tamano + i * 80, opacity: Math.max(opacidad - i * 0.025, 0.03), animationDelay: `${i * 0.06}s` }} />
      ))}
    </div>
  );
}

// Un elemento que gira alrededor del centro a cierta distancia; «trazo» dibuja la circunferencia.
export function CirculoOrbita({ children, radio = 120, duracion = 24, retraso = 0, inverso = false, trazo = true, tamano = 44 }) {
  return (
    <>
      {trazo && (
        <svg className="orbita-trazo" aria-hidden="true">
          <circle cx="50%" cy="50%" r={radio} fill="none" />
        </svg>
      )}
      <span className={`orbita-elemento ${inverso ? 'orbita-inversa' : ''}`}
        style={{ '--radio': radio, '--duracion': duracion, '--retraso': -retraso, width: tamano, height: tamano }}>
        {children}
      </span>
    </>
  );
}

// Escena decorativa: ondas y los íconos de MENTOR IA en órbita alrededor del centro.
export function EscenaOrbitas({ elementos }) {
  const efecto = useRef(null);
  // Pausa las animaciones CSS cuando la pestaña no está visible.
  useEffect(() => {
    const nodo = efecto.current;
    const alCambiar = () => nodo?.classList.toggle('escena-pausada', document.hidden);
    document.addEventListener('visibilitychange', alCambiar);
    return () => document.removeEventListener('visibilitychange', alCambiar);
  }, []);
  return (
    <div className="escena-orbitas" ref={efecto} aria-hidden="true">
      <Ondas />
      {elementos.map((elemento) => (
        <CirculoOrbita key={`${elemento.icono}-${elemento.radio}`} {...elemento}>
          <Icono nombre={elemento.icono} tamano={elemento.tamano ? elemento.tamano * 0.5 : 22} />
        </CirculoOrbita>
      ))}
    </div>
  );
}

