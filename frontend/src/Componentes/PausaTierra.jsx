import { Boca, Ojos, Zetas } from './Pausa.jsx';

// Pausa en tierra: de perfil, en cuatro patas y con la cara hacia quien mira, como un perezoso que baja
// del árbol y se arrastra despacio. El dibujo mira a la derecha; para ir a la izquierda se voltea con CSS.
// Cada extremidad cuelga de su hombro o cadera (data-pivote) para que el paso la gire desde ahí.
export const VISTA_TIERRA = { x: 318, y: 86, ancho: 254, alto: 154 };
export const CABEZA_TIERRA = { x: 500, y: 140, radio: 46 };
export const SUELO_TIERRA = 228;
// Hombros y caderas (x, y), alto hasta el suelo y cuánto se adelanta el pie: lo usa el paso de cuatro patas.
export const EXTREMIDADES_TIERRA = {
  'brazo-cerca': { pivote: [462, 176], largo: 52, adelante: 22 },
  'brazo-lejos': { pivote: [448, 170], largo: 58, adelante: 26 },
  'pierna-cerca': { pivote: [366, 186], largo: 42, adelante: -8 },
  'pierna-lejos': { pivote: [384, 182], largo: 46, adelante: -4 },
};

const TINTA = '#181B3E';
const GRIS = '#6B7494';
const GRIS_OSCURO = '#565E7D';
const GRIS_CLARO = '#A9B1CF';
const LIMA = '#C5EF6A';
const NARANJA = '#F0591A';
const CIELO = '#EAEEFF';

// Una extremidad: trazo grueso desde el pivote hasta el suelo, con garras curvas hacia adelante.
function Extremidad({ nombre, color, garras = true }) {
  const { pivote: [x, y], largo, adelante } = EXTREMIDADES_TIERRA[nombre];
  const pie = y + largo;
  const px = x + adelante;
  // Codo o rodilla un poco hacia afuera para que no se vea como un palo.
  const curva = `M${x} ${y} Q${x + adelante * 0.2 - 6} ${y + largo * 0.6} ${px} ${pie - 5}`;
  return (
    <g data-parte={nombre}>
      <path d={curva} fill="none" strokeWidth="22" />
      <path d={curva} fill="none" stroke={color} strokeWidth="14" />
      <ellipse cx={px + 2} cy={pie - 3} rx="11" ry="6" fill={color} />
      {garras && <path d={`M${px + 6} ${pie - 7} q10 -1 12 6 M${px + 9} ${pie - 3} q9 -1 10 5`} fill="none" strokeWidth="3" />}
    </g>
  );
}

export function DibujoPausaTierra({ estado = 'curioso' }) {
  const ojos = estado === 'tapado' ? 'dormido' : estado;
  return (
    <g data-parte="pausa-tierra" stroke={TINTA} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      {/* Lo que va detrás del cuerpo: el brazo y la pierna del lado lejano, un poco más oscuros. */}
      <Extremidad nombre="pierna-lejos" color={GRIS_OSCURO} garras={false} />
      <Extremidad nombre="brazo-lejos" color={GRIS_OSCURO} />
      {/* Cuerpo de perezoso: una bola peluda y abombada (sin cola ni picos), con el pelo colgando en flecos. */}
      <g data-parte="cuerpo-tierra">
        <path d="M354 196 C344 150 378 124 418 124 C452 124 476 142 478 172 L474 196 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 q-8 8 -15 0 z" fill={GRIS} />
        <ellipse cx="414" cy="156" rx="42" ry="20" fill={GRIS_CLARO} opacity="0.35" stroke="none" />
        {/* Un par de mechones sueltos sobre el lomo, despeinados hacia atrás */}
        <path d="M404 126 q-8 -6 -14 -2 M424 125 q-7 -7 -14 -4" fill="none" strokeWidth="3" />
      </g>
      <Extremidad nombre="pierna-cerca" color={GRIS} garras={false} />
      <Extremidad nombre="brazo-cerca" color={GRIS} />
      {/* Bufanda alrededor del cuello, con la punta colgando. */}
      <g data-parte="bufanda">
        <path d="M452 146 q12 20 4 42 l14 2 q8 -24 -4 -46 z" fill={LIMA} />
        <path d="M458 184 l-6 22 l12 0 z" fill={LIMA} />
      </g>
      <g data-parte="cabeza-tierra">
        <circle cx="500" cy="140" r="42" fill={GRIS} />
        <path d="M490 100 q4 -10 10 -2 q6 -8 10 2" fill="none" strokeWidth="3" />
        {/* La misma cara de Pausa (ojos y boca), corrida para esta cabeza. */}
        <g transform="translate(10 22)">
          <ellipse cx="490" cy="124" rx="33" ry="26" fill={CIELO} />
          <ellipse cx="473" cy="120" rx="11" ry="6.5" fill={TINTA} stroke="none" transform="rotate(-25 473 120)" />
          <ellipse cx="507" cy="120" rx="11" ry="6.5" fill={TINTA} stroke="none" transform="rotate(25 507 120)" />
          <g data-parte="ojos"><Ojos estado={ojos} /></g>
          <ellipse cx="490" cy="132" rx="6" ry="4" fill={TINTA} stroke="none" />
          <g data-parte="boca"><Boca estado={estado} /></g>
          <ellipse cx="465" cy="138" rx="7" ry="4" fill={NARANJA} opacity={estado === 'feliz' ? 0.85 : 0.4} stroke="none" />
          <ellipse cx="515" cy="138" rx="7" ry="4" fill={NARANJA} opacity={estado === 'feliz' ? 0.85 : 0.4} stroke="none" />
        </g>
      </g>
      {estado === 'dormido' && <g transform="translate(-190 14)"><Zetas /></g>}
    </g>
  );
}

// Pausa en tierra como SVG en línea; «volteado» lo hace mirar (y caminar) hacia la izquierda.
export default function PausaTierra({ estado = 'curioso', ancho = 112, volteado = false }) {
  const { x, y, ancho: w, alto: h } = VISTA_TIERRA;
  return (
    <svg className={`pausa pausa-tierra${volteado ? ' volteado' : ''}`} viewBox={`${x} ${y} ${w} ${h}`} width={ancho}
      height={Math.round((ancho * h) / w)} aria-hidden="true" focusable="false" overflow="visible" data-estado={estado}>
      <DibujoPausaTierra estado={estado} />
    </svg>
  );
}
