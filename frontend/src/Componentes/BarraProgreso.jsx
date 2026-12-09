import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion';
import { useMenosMovimiento } from '../hooks/useNavegacionUI.js';
import './BarraProgreso.css';

const limitar = (valor) => Math.min(100, Math.max(0, Math.round(Number(valor) || 0)));

/**
 * Barra de progreso animada (componente 52). Solo muestra progreso real:
 * - valor 0–100: llena desde el valor anterior, con el porcentaje sincronizado.
 * - valor null: modo indeterminado con un estado en texto (no se inventa un porcentaje).
 * decorativa: dentro de un enlace o tarjeta se anuncia como imagen con texto, no como control.
 */
export default function BarraProgreso({
  valor, etiqueta, textoValor, estado = 'Procesando…', mostrarPorcentaje = false, tono = 'lima', decorativa = false, className = '',
}) {
  const indeterminada = valor === null || valor === undefined;
  const objetivo = indeterminada ? 0 : limitar(valor);
  const menosMovimiento = useMenosMovimiento();
  const anterior = useRef(0);
  const [mostrado, setMostrado] = useState(menosMovimiento ? objetivo : 0);
  const vista = useRef(menosMovimiento ? objetivo : 0);
  const [destello, setDestello] = useState(0);
  // El resplandor solo sale la primera vez que se llega al 100 % mientras está a la vista.
  const completada = useRef(objetivo >= 100);
  const [resplandor, setResplandor] = useState(false);

  useEffect(() => {
    if (indeterminada) return undefined;
    // Parte de lo que se ve ahora, aunque la animación anterior no hubiera terminado.
    const desde = vista.current;
    const subio = objetivo > anterior.current;
    anterior.current = objetivo;
    if (objetivo >= 100 && !completada.current) {
      completada.current = true;
      if (!menosMovimiento) setResplandor(true);
    }
    if (menosMovimiento || desde === objetivo) {
      vista.current = objetivo;
      setMostrado(objetivo);
      return undefined;
    }
    if (subio) setDestello((vuelta) => vuelta + 1);
    // Se cancela la animación anterior si llega otro valor a mitad de camino.
    const control = animate(desde, objetivo, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (actual) => { vista.current = actual; setMostrado(actual); },
    });
    return () => control.stop();
  }, [objetivo, indeterminada, menosMovimiento]);

  const texto = indeterminada ? estado : (textoValor ?? `${objetivo} %`);
  const accesible = decorativa
    ? { role: 'img', 'aria-label': `${etiqueta}: ${texto}` }
    : {
      role: 'progressbar', 'aria-label': etiqueta, 'aria-valuemin': 0, 'aria-valuemax': 100,
      'aria-valuenow': indeterminada ? undefined : objetivo, 'aria-valuetext': texto, 'aria-busy': indeterminada || undefined,
    };

  return (
    <div className={`barra-progreso tono-${tono} ${indeterminada ? 'indeterminada' : ''} ${className}`}>
      <div className={`barra-progreso-pista ${resplandor ? 'resplandor' : ''}`} {...accesible} onAnimationEnd={(evento) => { if (evento.animationName === 'progreso-resplandor') setResplandor(false); }}>
        <div className="barra-progreso-relleno" style={indeterminada ? undefined : { width: `${mostrado}%` }}>
          {destello > 0 && !menosMovimiento && <span key={destello} className="barra-progreso-destello" aria-hidden="true" />}
        </div>
      </div>
      {mostrarPorcentaje && <span className="barra-progreso-valor" aria-hidden="true">{indeterminada ? estado : `${Math.round(mostrado)} %`}</span>}
    </div>
  );
}
