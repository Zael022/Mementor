import { useRef } from 'react';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { gsap, useGSAP } from '../utils/gsap.js';
import { useMascotaViva } from '../hooks/useMascotaViva.js';

// Pausa, la mascota de bienestar: «aprende a tu ritmo». Mismo estilo plano que Pausa paseante.
// Cada estado cambia partes del mismo dibujo: brazo derecho, ojos, boca y accesorios.
export const ESTADOS_PAUSA = ['bienvenida', 'leyendo', 'dormido'];
// Expresiones de Pausa paseante (Parte A): curiosidad, molestia en dos grados, cara tapada, caricia y bostezo.
export const ESTADOS_PAUSA_PASEANTE = ['curioso', 'molesto', 'enojado', 'tapado', 'feliz', 'bostezo'];
const TODOS_LOS_ESTADOS = [...ESTADOS_PAUSA, ...ESTADOS_PAUSA_PASEANTE];
export const VISTA_PAUSA = '362 30 276 215';
// Sin rama: el dibujo empieza en las garras, para colgarse de un borde de la página.
const VISTA_SIN_RAMA = '362 36 276 209';

// Estilo plano, sin contornos: la misma paleta y la misma cara que Pausa paseante (utils/pausaAnimada.js),
// copiada aquí para no cargar el motor de marcha en cada página.
const C = {
  pelo: '#7F88A9', peloOscuro: '#5D6687', cara: '#EAEEFF', tinta: '#181B3E', lima: '#C5EF6A', limaHonda: '#9CC746',
  naranja: '#F0591A', blanco: '#FFFFFF', cafe: '#8A5A3B', cafeOscuro: '#6E4529', azul: '#3452E1', grisClaro: '#A9B1CF',
};
// La cara se dibuja en las unidades de Pausa paseante (centro 0,0; radio 27) y se lleva a esta cabeza (490,118; radio 44).
const CARA = 'translate(490 118) scale(1.63)';
const BRAZO = 18;
const OJO = { x: 9.6, y: 1, radio: 4.2, pupila: 2.3 };
// En coordenadas de este dibujo: centro de cada ojo.
const OJOS = [-1, 1].map((lado) => ({ x: 490 + lado * OJO.x * 1.63, y: 118 + OJO.y * 1.63 }));

// Pata: almohadilla redonda con tres garras oscuras, girada según hacia dónde apunta.
function Pata({ x, y, giro = 0, color = C.pelo }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro}) scale(1.3)`}>
      <ellipse cx="0" cy="0" rx="7.2" ry="6.3" fill={color} />
      <path d="M-4.4 -3.6q-0.6 -6.2 3.6 -8.4M-0.4 -5q-0.4 -6.4 4 -8.4M3.6 -3.6q0.2 -5.6 4.2 -7.2" fill="none" stroke={C.tinta} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

// Brazo: un trazo de pelo con la pata al final.
function Brazo({ d, pata, color = C.pelo }) {
  return (
    <>
      <path d={d} fill="none" stroke={color} strokeWidth={BRAZO} strokeLinecap="round" />
      {pata && <Pata {...pata} color={color} />}
    </>
  );
}

// Brazo derecho: colgado de la rama, saludando o sosteniendo el libro.
function BrazoDerecho({ estado }) {
  if (estado === 'bienvenida') {
    return (
      <g data-parte="brazo-libre">
        <Brazo d="M524 130 q28 -2 40 -28" pata={{ x: 565, y: 98, giro: 20 }} />
      </g>
    );
  }
  if (estado === 'leyendo') {
    return <g data-parte="brazo-libre"><Brazo d="M524 130 q20 18 6 44" /></g>;
  }
  // Molestia fuerte: el brazo cruzado sobre la barriga.
  if (estado === 'enojado') {
    return (
      <g data-parte="brazo-libre">
        <Brazo d="M526 132 q4 34 -40 40" />
        <ellipse cx="482" cy="172" rx="10" ry="8.5" fill={C.pelo} />
      </g>
    );
  }
  // Se tapa los ojos con la mano.
  if (estado === 'tapado') {
    return (
      <g data-parte="brazo-libre">
        <Brazo d="M526 132 q22 -10 2 -16" />
        <ellipse cx="492" cy="119" rx="34" ry="13" fill={C.pelo} />
        <path d="M466 113 q-2 8 4 12 M478 109 q-2 10 3 15 M492 108 q-1 10 3 15" fill="none" stroke={C.peloOscuro} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    );
  }
  return <g data-parte="brazo-libre"><Brazo d="M524 128 q20 -30 14 -66" /></g>;
}

const BOCAS = {
  sonrisaAbierta: 'M-4.6 13.4Q0 19.6 4.6 13.4Z',
  sonrisa: 'M-5.2 13.2Q0 19 5.2 13.2',
  recta: 'M-4.2 15.2H4.2',
  triste: 'M-4.6 16.8Q0 12.2 4.6 16.8',
  dormido: 'M-2.8 14.4Q0 16.2 2.8 14.4',
};
const CEJAS = { molesto: 'M-14.5 -7.2L-5.5 -5.2M14.5 -7.2L5.5 -5.2', enojado: 'M-14.5 -9.4L-4.8 -4.4M14.5 -9.4L4.8 -4.4' };

export function Ojos({ estado }) {
  // Feliz (caricia): ojos cerrados como arcos hacia arriba.
  if (estado === 'feliz') {
    const d = [-1, 1].map((l) => `M${l * OJO.x - 3.6} ${OJO.y + 2}Q${l * OJO.x} ${OJO.y - 2.6} ${l * OJO.x + 3.6} ${OJO.y + 2}`).join('');
    return <path transform={CARA} d={d} fill="none" stroke={C.blanco} strokeWidth="1.9" strokeLinecap="round" />;
  }
  if (estado === 'dormido' || estado === 'bostezo') {
    const d = [-1, 1].map((l) => `M${l * OJO.x - 3.6} ${OJO.y + 0.6}Q${l * OJO.x} ${OJO.y + 3.8} ${l * OJO.x + 3.6} ${OJO.y + 0.6}`).join('');
    return <path transform={CARA} d={d} fill="none" stroke={C.cara} strokeWidth="1.7" strokeLinecap="round" />;
  }
  // Leyendo: la mirada baja hacia el libro. Curioso: ojos más abiertos.
  const dy = estado === 'leyendo' ? 2.5 : 0;
  const blanco = OJO.radio * 1.63 * (estado === 'curioso' ? 1.08 : estado === 'enojado' ? 0.86 : 1);
  const pupila = OJO.pupila * 1.63 * (estado === 'curioso' ? 1.12 : 1);
  const molesto = estado === 'molesto' || estado === 'enojado';
  return (
    <g data-parte="parpados">
      {OJOS.map((ojo) => <circle key={ojo.x} cx={ojo.x} cy={ojo.y} r={blanco} fill={C.blanco} />)}
      <g data-parte="pupilas">
        {OJOS.map((ojo) => <circle key={ojo.x} cx={ojo.x} cy={ojo.y + dy} r={pupila} fill={C.tinta} />)}
      </g>
      {/* Molestia: párpados a media altura y cejas inclinadas hacia el centro. */}
      {estado === 'molesto' && (
        <path transform={CARA} fill={C.tinta}
          d={[-1, 1].map((l) => `M${l * OJO.x - OJO.radio - 0.4} ${OJO.y + 0.3}A${OJO.radio + 0.4} ${OJO.radio + 0.4} 0 0 1 ${l * OJO.x + OJO.radio + 0.4} ${OJO.y + 0.3}Z`).join('')} />
      )}
      {molesto && <path data-parte="cejas" transform={CARA} d={CEJAS[estado]} fill="none" stroke={C.tinta} strokeWidth="2.1" strokeLinecap="round" />}
    </g>
  );
}

export function Boca({ estado }) {
  const comun = { transform: CARA, stroke: C.tinta, strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
  if (estado === 'bienvenida' || estado === 'curioso') return <path {...comun} d={BOCAS.sonrisaAbierta} fill={C.tinta} />;
  if (estado === 'bostezo') return <ellipse transform={CARA} cx="0" cy="15.6" rx="3.4" ry="4.4" fill={C.tinta} />;
  if (estado === 'dormido') return <path {...comun} d={BOCAS.dormido} fill="none" />;
  if (estado === 'molesto') return <path {...comun} d={BOCAS.recta} fill="none" />;
  if (estado === 'enojado') return <path {...comun} d={BOCAS.triste} fill="none" />;
  return <path {...comun} d={BOCAS.sonrisa} fill="none" />;
}

// Libro abierto sobre la barriga (solo al leer).
function Libro() {
  return (
    <g data-parte="libro">
      <path d="M456 166 l34 9 l34 -9 v32 l-34 9 l-34 -9 z" fill={C.azul} />
      <path d="M461 165 l29 7 v29 l-29 -7 z" fill={C.cara} />
      <path d="M490 172 l29 -7 v29 l-29 7 z" fill={C.blanco} />
      <path d="M467 175 l17 4 M467 183 l17 4 M496 179 l17 -4 M496 187 l17 -4" fill="none" stroke={C.grisClaro} strokeWidth="2" strokeLinecap="round" />
      <Pata x={532} y={176} giro={-70} />
    </g>
  );
}

// «z» suaves de dormir, dibujadas con trazos para no depender de la tipografía.
export function Zetas() {
  return (
    <g data-parte="zetas" fill="none" stroke={C.peloOscuro} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path data-parte="z" d="M550 118 h9 l-9 10 h9" />
      <path data-parte="z" d="M566 100 h12 l-12 13 h12" />
      <path data-parte="z" d="M584 80 h14 l-14 15 h14" />
    </g>
  );
}

// Dibujo completo de Pausa. Con «rama» en falso se cuelga de lo que tenga encima (por ejemplo, la barra superior).
export function DibujoPausa({ estado = 'leyendo', rama = true }) {
  const brazoFuera = !['leyendo', 'enojado', 'tapado'].includes(estado);
  const dosManos = !rama && !['bienvenida', 'leyendo', 'enojado', 'tapado'].includes(estado);
  return (
    <g data-parte="pausa">
      {rama && <g data-parte="rama">
        <path d="M378 62 q120 -14 246 6" fill="none" stroke={C.cafe} strokeWidth="12" strokeLinecap="round" />
        <path d="M420 58 q40 -4 70 -3 M540 58 q30 2 50 5" fill="none" stroke={C.cafeOscuro} strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
        <ellipse cx="396" cy="48" rx="16" ry="8" fill={C.lima} transform="rotate(-25 396 48)" />
        <ellipse cx="604" cy="52" rx="16" ry="8" fill={C.lima} transform="rotate(25 604 52)" />
        <ellipse cx="582" cy="76" rx="12" ry="6" fill={C.limaHonda} transform="rotate(40 582 76)" />
      </g>}
      {/* Todo lo que cuelga se mueve junto: el reposo balancea «colgado» y el toque, «colgado-toque». */}
      <g data-parte="colgado-toque"><g data-parte="colgado">
      <g data-parte="brazo-rama">
        <Brazo d="M456 128 q-20 -30 -14 -66" color={C.peloOscuro} pata={{ x: 442, y: 60, color: C.peloOscuro }} />
      </g>
      {dosManos && <Brazo d="M524 128 q20 -30 14 -66" color={C.peloOscuro} pata={{ x: 538, y: 60 }} />}
      {brazoFuera && !dosManos && <BrazoDerecho estado={estado} />}
      {/* Patas traseras y cuerpo: un frijol de pelo con mechones apenas más oscuros. */}
      <Pata x={466} y={226} giro={180} />
      <Pata x={514} y={226} giro={180} />
      <ellipse cx="490" cy="176" rx="50" ry="53" fill={C.pelo} />
      <path d="M466 204 q5 5 10 1 M486 210 q5 5 10 1 M506 204 q5 5 10 1" fill="none" stroke={C.peloOscuro} strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
      {/* Bufanda lima: banda al cuello y la punta colgando del nudo. */}
      <g data-parte="bufanda">
        <path d="M450 152 q40 20 80 0 l-3 12 q-37 17 -74 0 z" fill={C.lima} />
        <path d="M512 162 l-4 28 l9 2 l6 -28 z" fill={C.limaHonda} />
        <path d="M516 162 l9 26 l8 -4 l-9 -24 z" fill={C.lima} />
        <circle cx="515" cy="163" r="7" fill={C.lima} />
      </g>
      {estado === 'leyendo' && <><Libro /><BrazoDerecho estado={estado} /></>}
      {estado === 'enojado' && <BrazoDerecho estado={estado} />}
      <g data-parte="cabeza">
        <path transform={CARA} d="M-8 -24.5Q-5.5 -33.5 -1 -26.4Q2.4 -34.5 6.8 -25.6Z" fill={C.pelo} />
        <circle cx="490" cy="118" r="44" fill={C.pelo} />
        <g transform={CARA}>
          <ellipse cx="0" cy="4" rx="21.5" ry="18" fill={C.cara} />
          <ellipse cx={-OJO.x} cy={OJO.y + 0.6} rx="9.6" ry="6.2" fill={C.tinta} transform={`rotate(-22 ${-OJO.x} ${OJO.y})`} />
          <ellipse cx={OJO.x} cy={OJO.y + 0.6} rx="9.6" ry="6.2" fill={C.tinta} transform={`rotate(22 ${OJO.x} ${OJO.y})`} />
        </g>
        <g data-parte="ojos"><Ojos estado={estado} /></g>
        <ellipse transform={CARA} cx="0" cy="9.6" rx="3.9" ry="2.7" fill={C.tinta} />
        <g data-parte="boca"><Boca estado={estado} /></g>
        {[-1, 1].map((lado) => (
          <ellipse key={lado} transform={CARA} cx={lado * 14.8} cy="11" rx="4.2" ry="2.5" fill={C.naranja} opacity={estado === 'feliz' || estado === 'enojado' ? 0.85 : 0.4} />
        ))}
      </g>
      {estado === 'tapado' && <BrazoDerecho estado={estado} />}
      {/* Garras sobre la rama: el brazo derecho solo se agarra cuando duerme. */}
      {rama && estado === 'dormido' && <Pata x={538} y={60} />}
      {estado === 'dormido' && <Zetas />}
      </g></g>
    </g>
  );
}

const parte = (raiz, nombre) => raiz.querySelector(`[data-parte="${nombre}"]`);

// Movimientos lentos y tranquilos, una sola vez por evento.
export function animarEstadoPausa(raiz, estado) {
  const linea = gsap.timeline({ defaults: { ease: 'sine.inOut' } });
  if (estado === 'bienvenida') {
    linea.to(parte(raiz, 'brazo-libre'), { rotation: 12, svgOrigin: '524 130', duration: 0.9, yoyo: true, repeat: 3 });
  } else if (estado === 'leyendo') {
    const parpados = parte(raiz, 'parpados');
    if (parpados) linea.to(parpados, { scaleY: 0.1, svgOrigin: '490 120', duration: 0.35, yoyo: true, repeat: 1 });
    linea.from(parte(raiz, 'libro'), { y: 6, duration: 0.8 }, 0);
  } else if (estado === 'dormido') {
    linea.from(raiz.querySelectorAll('[data-parte="z"]'), { opacity: 0, y: 8, duration: 0.8, stagger: 0.35, ease: 'power1.out' });
  }
  return linea;
}

// Pausa como SVG en línea. «animacion» es un contador: cada cambio reproduce el estado una vez.
// Con «viva», mira al puntero y se balancea en reposo; «toque» es un contador para reaccionar al tocarla.
export default function Pausa({
  estado = 'leyendo', animacion = 0, ancho = 120, parpadeo = true, rama = true, viva = false, toque = 0, className = '', alTerminar,
}) {
  const raiz = useRef(null);
  const pose = TODOS_LOS_ESTADOS.includes(estado) ? estado : 'leyendo';

  useGSAP(() => {
    if (!animacion || prefiereMenosMovimiento()) {
      if (animacion) alTerminar?.();
      return;
    }
    animarEstadoPausa(raiz.current, pose).eventCallback('onComplete', () => alTerminar?.());
  }, { scope: raiz, dependencies: [animacion, pose] });

  useMascotaViva(raiz, { personaje: 'pausa', viva, toque, pose });

  // Parpadeo lento de lectura cada varios segundos; nunca dormida ni con «menos movimiento».
  useGSAP(() => {
    if (!parpadeo || ancho < 80 || pose !== 'leyendo' || prefiereMenosMovimiento()) return;
    const parpados = raiz.current.querySelector('[data-parte="parpados"]');
    gsap.timeline({ repeat: -1, repeatDelay: 8, delay: 5 })
      .to(parpados, { scaleY: 0.1, svgOrigin: '490 120', duration: 0.3, ease: 'sine.in' })
      .to(parpados, { scaleY: 1, svgOrigin: '490 120', duration: 0.4, ease: 'sine.out' });
  }, { scope: raiz, dependencies: [pose, parpadeo, ancho] });

  return (
    <svg ref={raiz} className={`pausa ${className}`.trim()} viewBox={rama ? VISTA_PAUSA : VISTA_SIN_RAMA} width={ancho}
      height={Math.round((ancho * (rama ? 215 : 209)) / 276)} aria-hidden="true" focusable="false" overflow="visible" data-estado={pose}>
      <DibujoPausa estado={pose} rama={rama} />
    </svg>
  );
}
