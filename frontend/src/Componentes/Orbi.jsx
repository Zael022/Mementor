import { useId, useRef } from 'react';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { gsap, useGSAP } from '../utils/gsap.js';
import { useMascotaViva } from '../hooks/useMascotaViva.js';

// Orbi, la mascota principal (docs/marca/mascotas/orbi.svg). Cada estado cambia partes del mismo dibujo.
export const ESTADOS_ORBI = ['saludo', 'animo', 'pensando', 'celebrando', 'descanso'];
export const VISTA_ORBI = '70 36 236 184';

// Estilo plano, sin contornos, como Pausa: las partes se separan por tono, no por una línea tinta.
const C = {
  tinta: '#181B3E', birrete: '#2A2F5E', azul: '#3452E1', cuerpo: '#6F86FF', tono: '#5A72F5', sombra: '#6178FA',
  luz: '#8C9EFF', lima: '#C5EF6A', limaHonda: '#9CC746', naranja: '#F0591A', cielo: '#EAEEFF', grisClaro: '#A9B1CF', blanco: '#FFFFFF',
};
const BRAZO = 13;

// Posición del brazo libre según el estado (hombro fijo en el cuerpo).
const BRAZO_SALUDO = {
  normal: { trazo: 'M128 146 q-24 -6 -30 -28', mano: [97, 113] },
  arriba: { trazo: 'M128 140 q-22 -14 -22 -40', mano: [106, 99] },
  abajo: { trazo: 'M130 154 q-10 10 -10 22', mano: [120, 178] },
};
const brazoDe = (estado) => (estado === 'celebrando' ? BRAZO_SALUDO.arriba : estado === 'descanso' ? BRAZO_SALUDO.abajo : BRAZO_SALUDO.normal);
const BIRRETE_CELEBRANDO = 'translate(0 -14) rotate(-14 183 72)';

// Silueta del dibujo: la usan el papel y la sombra del sticker para seguir la misma pose.
export function SiluetaOrbi({ estado = 'saludo' }) {
  const brazo = brazoDe(estado);
  const doblado = estado === 'descanso';
  return (
    <>
      <path d={brazo.trazo} fill="none" strokeWidth="34" />
      <path d="M234 150 q22 -4 28 -22" fill="none" strokeWidth="34" />
      <circle cx={brazo.mano[0]} cy={brazo.mano[1]} r="19" />
      <circle cx="262" cy="130" r="18" />
      {doblado
        ? <rect x="248" y="94" width="26" height="36" rx="3" strokeWidth="22" transform="rotate(10 268 108)" />
        : <rect x="246" y="90" width="44" height="36" rx="3" strokeWidth="22" transform="rotate(10 268 108)" />}
      <ellipse cx="162" cy="196" rx="21" ry="16" />
      <ellipse cx="198" cy="196" rx="21" ry="16" />
      <circle cx="180" cy="132" r="64" />
      <g transform={estado === 'celebrando' ? BIRRETE_CELEBRANDO : undefined}>
        <path d="M158 82 q22 -8 46 2 q-4 8 -22 8 q-18 0 -24 -10 z" strokeWidth="22" />
        <path d="M142 72 l42 -18 l40 16 l-42 18 z" strokeWidth="22" />
        <path d="M220 70 q6 10 4 24" fill="none" strokeWidth="18" />
        <circle cx="224" cy="97" r="13" />
      </g>
    </>
  );
}

const trazoTinta = { fill: 'none', stroke: C.tinta, strokeLinecap: 'round', strokeLinejoin: 'round' };

function Ojos({ estado }) {
  if (estado === 'celebrando') {
    // Ojos felices, cerrados hacia arriba.
    return <path d="M152 127 q10 -13 20 0 M188 127 q10 -13 20 0" {...trazoTinta} strokeWidth="4.5" />;
  }
  if (estado === 'descanso') {
    // Ojos cerrados y tranquilos.
    return <path d="M152 124 q10 8 20 0 M188 124 q10 8 20 0" {...trazoTinta} strokeWidth="4" />;
  }
  // Pensando: mira hacia arriba y a la derecha. Ánimo: pupilas un poco más grandes.
  const [dx, dy] = estado === 'pensando' ? [2, -6] : [0, 0];
  const pupila = estado === 'animo' ? 7.4 : 6.6;
  return (
    <g data-parte="parpados">
      {[162, 198].map((x) => <ellipse key={x} cx={x} cy="124" rx="11.5" ry="13.5" fill={C.blanco} />)}
      <g data-parte="pupilas">
        {[165, 201].map((x) => <circle key={x} cx={x + dx} cy={126 + dy} r={pupila} fill={C.tinta} />)}
        {[167.5, 203.5].map((x) => <circle key={x} cx={x + dx} cy={122.5 + dy} r="2.3" fill={C.blanco} />)}
      </g>
    </g>
  );
}

function Boca({ estado }) {
  if (estado === 'animo') {
    return (
      <g>
        <path d="M165 138 q15 18 30 0 z" fill={C.tinta} />
        <path d="M173 145 q7 5 14 0 q-7 -3 -14 0 z" fill={C.naranja} />
      </g>
    );
  }
  if (estado === 'celebrando') {
    return (
      <g>
        <path d="M163 137 q17 22 34 0 z" fill={C.tinta} />
        <path d="M172 146 q8 6 16 0 q-8 -4 -16 0 z" fill={C.naranja} />
      </g>
    );
  }
  if (estado === 'pensando') return <ellipse cx="183" cy="144" rx="4.2" ry="4.8" fill={C.tinta} />;
  if (estado === 'descanso') return <path d="M173 142 q7 5 14 0" {...trazoTinta} strokeWidth="3.2" />;
  return <path d="M170 139 q10 10 20 0 z" fill={C.tinta} />;
}

// Mapa con el camino punteado sobre una tapa azul; en descanso queda doblado por la mitad.
function Mapa({ estado, recorte }) {
  if (estado === 'descanso') {
    return (
      <g transform="rotate(10 268 108)">
        <rect x="248" y="94" width="26" height="34" rx="3.5" fill={C.azul} />
        <rect x="250" y="96" width="22" height="30" rx="2" fill={C.cielo} />
        <path d="M261 97 v28" fill="none" stroke={C.grisClaro} strokeWidth="1.6" />
        <path d="M254 116 q4 -6 8 -3" fill="none" stroke={C.naranja} strokeWidth="2.5" strokeDasharray="4 4" strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g transform="rotate(10 268 108)">
      <rect x="246" y="90" width="44" height="36" rx="3.5" fill={C.azul} />
      <rect x="248" y="92" width="40" height="32" rx="2" fill={C.cielo} />
      <path d="M261 92.5 v31 M275 92.5 v31" fill="none" stroke={C.grisClaro} strokeWidth="1.2" opacity="0.7" />
      {recorte && <clipPath id={recorte}><rect data-parte="trazo-camino" x="250" y="94" width="36" height="28" /></clipPath>}
      <path d="M254 114 q8 -12 16 -4 q8 8 14 -6" fill="none" stroke={C.naranja} strokeWidth="2.5" strokeDasharray="4 4" strokeLinecap="round"
        clipPath={recorte ? `url(#${recorte})` : undefined} />
      <circle cx="284" cy="104" r="2.6" fill={C.naranja} />
    </g>
  );
}

// Brazo: un trazo azul medio con la mano redonda al final (sin contorno).
function Brazo({ trazo, mano }) {
  return (
    <>
      <path d={trazo} fill="none" stroke={C.tono} strokeWidth={BRAZO} strokeLinecap="round" />
      <circle cx={mano[0]} cy={mano[1]} r="10" fill={C.tono} />
    </>
  );
}

// Dibujo completo de Orbi; «idBase» viene de useId para que los recortes no choquen entre varias copias.
export function DibujoOrbi({ estado = 'saludo', idBase }) {
  const brazo = brazoDe(estado);
  const recorte = idBase ? `${idBase}-camino` : null;
  const rubor = estado === 'animo' || estado === 'celebrando' ? 0.75 : 0.45;
  return (
    <g data-parte="orbi">
      <g data-parte="brazo-saludo"><Brazo trazo={brazo.trazo} mano={brazo.mano} /></g>
      <g data-parte="pies">
        <ellipse cx="162" cy="195" rx="13" ry="8" fill={C.azul} />
        <ellipse cx="198" cy="195" rx="13" ry="8" fill={C.azul} />
      </g>
      <g data-parte="cuerpo">
        <circle cx="180" cy="132" r="55" fill={C.cuerpo} />
        {/* Sombra plana en la parte de abajo y un brillo arriba: dan volumen sin contorno. */}
        <path d="M125 134 a55 55 0 0 0 110 0 q-55 34 -110 0 z" fill={C.sombra} />
        <path d="M140 96 q14 -16 34 -18" fill="none" stroke={C.luz} strokeWidth="5" strokeLinecap="round" />
        <circle cx="146" cy="108" r="6" fill={C.tono} />
        <circle cx="214" cy="104" r="4" fill={C.tono} />
        <circle cx="208" cy="168" r="3.5" fill={C.tono} />
      </g>
      <g data-parte="brazo-mapa">
        <path d="M234 150 q22 -4 28 -22" fill="none" stroke={C.tono} strokeWidth={BRAZO} strokeLinecap="round" />
        <g data-parte="mapa"><Mapa estado={estado} recorte={recorte} /></g>
        <circle cx="262" cy="130" r="10" fill={C.tono} />
      </g>
      <g data-parte="cinturon">
        <path d="M126 146 q54 24 108 0" fill="none" stroke={C.azul} strokeWidth="7" strokeLinecap="round" />
        {estado === 'animo' && (
          <g data-parte="brillo-hebilla">
            <circle cx="180" cy="158" r="15" fill={C.lima} opacity="0.45" />
            <path d="M158 158 h-7 M202 158 h7 M165 171 l-5 5 M195 171 l5 5" fill="none" stroke={C.lima} strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        <circle data-parte="hebilla" cx="180" cy="158" r="8.5" fill={C.lima} />
        <circle cx="180" cy="158" r="3.6" fill={C.limaHonda} />
      </g>
      <g data-parte="ojos"><Ojos estado={estado} /></g>
      <g data-parte="mejillas">
        <ellipse cx="146" cy="140" rx="7" ry="4" fill={C.naranja} opacity={rubor} />
        <ellipse cx="214" cy="140" rx="7" ry="4" fill={C.naranja} opacity={rubor} />
      </g>
      <g data-parte="boca"><Boca estado={estado} /></g>
      <g data-parte="birrete">
        <g transform={estado === 'celebrando' ? BIRRETE_CELEBRANDO : undefined}>
          <path d="M158 82 q22 -8 46 2 q-4 8 -22 8 q-18 0 -24 -10 z" fill={C.tinta} />
          <path d="M142 72 l42 -18 l40 16 l-42 18 z" fill={C.birrete} />
          <circle cx="183" cy="71" r="3" fill={C.tinta} />
          <g data-parte="borla">
            <path d="M183 71 q30 -6 37 -1 q6 10 4 24" fill="none" stroke={C.naranja} strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="224" cy="98" rx="4.5" ry="5.5" fill={C.naranja} />
          </g>
        </g>
      </g>
    </g>
  );
}

const parte = (raiz, nombre) => raiz.querySelector(`[data-parte="${nombre}"]`);

// Movimiento de cada estado. Siempre termina en la pose que dibuja React (sin estilos sueltos).
export function animarEstadoOrbi(raiz, estado) {
  const linea = gsap.timeline({ defaults: { ease: 'power2.out' } });
  const orbi = parte(raiz, 'orbi');
  if (estado === 'saludo') {
    linea.to(parte(raiz, 'brazo-saludo'), { rotation: -16, svgOrigin: '128 146', duration: 0.18, yoyo: true, repeat: 5, ease: 'sine.inOut' });
  } else if (estado === 'animo') {
    linea.from(orbi, { y: 6, scaleY: 0.94, svgOrigin: '180 200', duration: 0.35, ease: 'back.out(2)' });
    const brillo = parte(raiz, 'brillo-hebilla');
    if (brillo) linea.from(brillo, { opacity: 0, scale: 0.4, svgOrigin: '180 158', duration: 0.5 }, 0);
  } else if (estado === 'pensando') {
    linea.from(parte(raiz, 'ojos'), { y: 5, duration: 0.3 });
    const trazo = parte(raiz, 'trazo-camino');
    // El camino del mapa aparece punto por punto.
    if (trazo) linea.fromTo(trazo, { attr: { width: 0 } }, { attr: { width: 36 }, duration: 1.2, ease: 'steps(8)' }, 0);
  } else if (estado === 'celebrando') {
    linea.to(orbi, { y: -18, duration: 0.22, ease: 'power2.out' })
      .to(orbi, { y: 0, duration: 0.3, ease: 'bounce.out' })
      .from(parte(raiz, 'birrete'), { y: 16, rotation: 14, svgOrigin: '183 72', duration: 0.6, ease: 'back.out(1.6)' }, 0);
  } else if (estado === 'descanso') {
    linea.from(orbi, { y: -3, duration: 0.8, ease: 'sine.out' });
  }
  return linea;
}

// Parpadeo sutil cada varios segundos (solo con los ojos abiertos y sin «menos movimiento»).
export function useParpadeo(raiz, estado, activo = true) {
  useGSAP(() => {
    if (!activo || prefiereMenosMovimiento() || !['saludo', 'animo', 'pensando'].includes(estado)) return;
    const parpados = raiz.current?.querySelector('[data-parte="parpados"]');
    if (!parpados) return;
    gsap.timeline({ repeat: -1, repeatDelay: 6.5, delay: 4 })
      .to(parpados, { scaleY: 0.1, svgOrigin: '180 124', duration: 0.08, ease: 'power1.in' })
      .to(parpados, { scaleY: 1, svgOrigin: '180 124', duration: 0.12, ease: 'power1.out' });
  }, { scope: raiz, dependencies: [estado, activo] });
}

// Orbi como SVG en línea. «animacion» es un contador: cada vez que cambia se reproduce el estado una vez.
// Con «viva», mira al puntero y flota en reposo; «toque» es otro contador para reaccionar al tocarlo.
export default function Orbi({ estado = 'saludo', animacion = 0, ancho = 120, parpadeo = true, viva = false, toque = 0, className = '', alTerminar }) {
  const raiz = useRef(null);
  const idBase = `orbi${useIdSeguro()}`;
  const pose = ESTADOS_ORBI.includes(estado) ? estado : 'saludo';

  useGSAP(() => {
    if (!animacion || prefiereMenosMovimiento()) {
      if (animacion) alTerminar?.();
      return;
    }
    animarEstadoOrbi(raiz.current, pose).eventCallback('onComplete', () => alTerminar?.());
  }, { scope: raiz, dependencies: [animacion, pose] });
  useParpadeo(raiz, pose, parpadeo && ancho >= 80);
  useMascotaViva(raiz, { personaje: 'orbi', viva, toque, pose });

  return (
    <svg ref={raiz} className={`orbi ${className}`.trim()} viewBox={VISTA_ORBI} width={ancho} height={Math.round((ancho * 184) / 236)}
      aria-hidden="true" focusable="false" overflow="visible" data-estado={pose}>
      <g data-parte="flotar"><DibujoOrbi estado={pose} idBase={idBase} /></g>
    </svg>
  );
}

// useId devuelve «:r1:»; se limpia para usarlo dentro de url(#…).
export function useIdSeguro() {
  return useId().replace(/[^a-zA-Z0-9_-]/g, '');
}
