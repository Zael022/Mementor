// Marcha de Pausa paseante: esqueleto, plan de pasos y forma de brazos y patas.
// Todo se mide en unidades del dibujo (no en píxeles) y son funciones puras: se prueban sin dibujar nada.
// La regla de oro: una mano agarrada nunca se desliza y cada brazo se dibuja siempre del hombro a la mano,
// así nada queda suelto ni flotando.

// Marcha diagonal, como un perezoso real: brazo de este lado, pierna del otro, brazo del otro, pierna de este.
export const ORDEN_PASOS = ['brazoCerca', 'piernaLejos', 'brazoLejos', 'piernaCerca'];

// Medidas desde el centro del cuerpo: x positiva = hacia donde mira; y positiva = hacia abajo.
// raiz: hombro o cadera. casa: x de la mano en reposo. largo: largo del brazo estirado.
// dobla: hacia dónde sale el codo o la rodilla cuando la mano queda más cerca que el largo del brazo.
// garras: giro de las garras (0 = hacia arriba, como al colgarse; 90 = hacia adelante, como al arrastrarse).
export const ESQUELETOS = {
  // Las casas de brazo y pierna del mismo lado son simétricas (±): así, al darse vuelta, cada mano cae justo
  // en la casa de la otra y ninguna tiene que moverse.
  colgado: {
    vista: { x: -96, y: -16, ancho: 192, alto: 150 },
    agarre: 4, // y de la mano agarrada: justo debajo del borde (y = 0); las garras quedan encima
    centro: 92, // y del centro del cuerpo en reposo
    cuerpo: { largo: 116, alto: 54 },
    cabeza: { x: 54, y: 8, radio: 27 },
    cuello: { x: 24, y: 2 },
    zancada: 40,
    paso: 0.72, // segundos por medio paso (unos 11 px/s: lento, como un perezoso)
    alzado: 13, // cuánto baja la mano al soltarse para avanzar
    extremidades: {
      piernaLejos: { raiz: [-46, -16], casa: -47, largo: 72, grosor: 12, dobla: [1, 0], lado: 'lejos', garras: 0 },
      brazoLejos: { raiz: [46, -16], casa: 47, largo: 72, grosor: 12, dobla: [-1, 0], lado: 'lejos', garras: 0 },
      piernaCerca: { raiz: [-22, -23], casa: -23, largo: 65, grosor: 13.5, dobla: [1, 0], lado: 'cerca', garras: 0 },
      brazoCerca: { raiz: [22, -23], casa: 23, largo: 65, grosor: 13.5, dobla: [-1, 0], lado: 'cerca', garras: 0 },
    },
  },
  tierra: {
    vista: { x: -96, y: 22, ancho: 192, alto: 84 },
    suelo: 102,
    agarre: 98, // y de la mano apoyada en el suelo
    centro: 80,
    cuerpo: { largo: 118, alto: 42 },
    cabeza: { x: 58, y: -20, radio: 26 },
    cuello: { x: 30, y: -6 },
    zancada: 32,
    paso: 0.62,
    alzado: 9,
    extremidades: {
      piernaLejos: { raiz: [-30, -4], casa: -52, largo: 38, grosor: 12, dobla: [0, -1], lado: 'lejos', garras: 100 },
      brazoLejos: { raiz: [30, -4], casa: 52, largo: 38, grosor: 12, dobla: [0, -1], lado: 'lejos', garras: 90 },
      piernaCerca: { raiz: [-38, 2], casa: -72, largo: 44, grosor: 13.5, dobla: [0, -1], lado: 'cerca', garras: 100 },
      brazoCerca: { raiz: [38, 2], casa: 72, largo: 44, grosor: 13.5, dobla: [0, -1], lado: 'cerca', garras: 90 },
    },
  },
};

export const lerp = (a, b, t) => a + (b - a) * t;
export const limitar = (valor, minimo, maximo) => Math.min(maximo, Math.max(minimo, valor));
// Suavizados: arranca y llega despacio; «mezcla» nunca se detiene del todo (avance parejo con un poco de vaivén).
export const suave = (t) => (1 - Math.cos(Math.PI * limitar(t, 0, 1))) / 2;
export const mezcla = (t) => 0.4 * limitar(t, 0, 1) + 0.6 * suave(t);
export const entrando = (t) => limitar(t, 0, 1) ** 2;
export const saliendo = (t) => 1 - (1 - limitar(t, 0, 1)) ** 2;

// Plan de un viaje del cuerpo desde «cuerpo» hasta «destino» (x en unidades). «manos» dice dónde está agarrada
// cada mano ahora; «casas», cuánto adelante del cuerpo va cada una en reposo (ya con el signo de hacia dónde mira).
// Cada medio paso mueve una sola mano mientras el cuerpo avanza; las otras tres quedan fijas.
// Arranca y frena con pasos cortos (1, 2, 3 y 4 dieciseisavos de zancada) y termina con todas las manos en su casa.
export function planificarMarcha({ cuerpo, destino, manos, casas, zancada, duracion, orden = ORDEN_PASOS }) {
  const distancia = destino - cuerpo;
  const total = Math.abs(distancia);
  if (total < 0.5) return [];
  const sentido = Math.sign(distancia);
  const ciclos = Math.max(0, Math.round(total / zancada - 1.25));
  const z = total / (ciclos + 1.25); // zancada real: así el viaje termina justo en el destino
  const tramos = [1, 2, 3, 4, ...Array(4 * ciclos).fill(4), 4, 3, 2, 1];
  const posiciones = [cuerpo];
  for (const tramo of tramos) posiciones.push(posiciones.at(-1) + sentido * (tramo / 16) * z);
  posiciones[posiciones.length - 1] = destino;
  const ultimo = tramos.length;
  const manosAhora = { ...manos };
  return tramos.map((tramo, k) => {
    const nombre = orden[k % orden.length];
    // La mano se agarra a mitad de camino entre donde queda el cuerpo ahora y donde estará cuando le toque otra vez,
    // así va igual de adelante al agarrarse que de atrás al soltarse. En la última vuelta vuelve a su casa.
    const base = k >= ultimo - orden.length ? destino : (posiciones[k + 1] + posiciones[Math.min(k + orden.length, ultimo)]) / 2;
    const paso = {
      extremidad: nombre,
      desde: manosAhora[nombre],
      hasta: base + casas[nombre],
      cuerpoDesde: posiciones[k],
      cuerpoHasta: posiciones[k + 1],
      duracion: duracion * (0.55 + 0.45 * (tramo / 4)),
    };
    manosAhora[nombre] = paso.hasta;
    return paso;
  });
}

// Acomoda las manos que quedaron lejos de su casa (después de detenerse a medio camino), una por una y sin mover el cuerpo.
export function planificarAcomodo({ cuerpo, manos, casas, duracion, tolerancia = 3, orden = ORDEN_PASOS }) {
  return orden
    .filter((nombre) => Math.abs(manos[nombre] - (cuerpo + casas[nombre])) > tolerancia)
    .map((nombre) => ({
      extremidad: nombre, desde: manos[nombre], hasta: cuerpo + casas[nombre], cuerpoDesde: cuerpo, cuerpoHasta: cuerpo, duracion: duracion * 0.8,
    }));
}

// Casas de cada mano respecto del cuerpo según hacia dónde mira (1 = derecha, -1 = izquierda).
export function casasPara(esqueleto, mira) {
  return Object.fromEntries(Object.entries(esqueleto.extremidades).map(([nombre, parte]) => [nombre, mira * parte.casa]));
}

// Al darse vuelta colgado, el cuerpo gira debajo de las manos: lo que era la mano de adelante pasa a ser
// la de atrás. Se intercambian en el instante en que el cuerpo queda de frente, cuando hombros y caderas coinciden.
export const PAREJAS_AL_GIRAR = [['brazoCerca', 'piernaCerca'], ['brazoLejos', 'piernaLejos']];

// Trazo de un brazo o pata: empieza exactamente en el hombro y termina exactamente en la mano.
// Si la mano queda más cerca que el largo del brazo, el brazo se curva (codo o rodilla) en proporción a lo que
// sobra; si queda más lejos, se estira un poco en línea recta. Devuelve el «d» de un camino SVG y el punto de control.
export function trazoExtremidad(raiz, mano, largo, dobla) {
  const [x1, y1] = raiz;
  const [x2, y2] = mano;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cuerda = Math.hypot(dx, dy) || 0.0001;
  // Curva suave y proporcional: un cambio pequeño de distancia no hace temblar el brazo.
  const altura = Math.min(largo * 0.4, Math.max(0, largo - cuerda) * 0.55);
  let nx = -dy / cuerda;
  let ny = dx / cuerda;
  if (nx * dobla[0] + ny * dobla[1] < 0) {
    nx = -nx;
    ny = -ny;
  }
  // El control de una curva cuadrática queda al doble de la altura que alcanza la curva.
  const cx = (x1 + x2) / 2 + nx * altura * 2;
  const cy = (y1 + y2) / 2 + ny * altura * 2;
  const r = (n) => Math.round(n * 100) / 100;
  return { d: `M${r(x1)} ${r(y1)}Q${r(cx)} ${r(cy)} ${r(x2)} ${r(y2)}`, control: [cx, cy], altura };
}

// Punto de una curva cuadrática (sirve para comprobar que el trazo pasa por el hombro y la mano).
export function puntoCurva([x1, y1], [cx, cy], [x2, y2], t) {
  const u = 1 - t;
  return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2];
}

// Transformación del cuerpo: gira y escala un punto medido desde el centro del cuerpo y lo lleva al dibujo.
// «mira» va de 1 a -1 (al darse vuelta pasa por 0). Hombros, cuello y cabeza usan la misma cuenta que el cuerpo,
// así siempre quedan pegados a él aunque respire o se balancee.
export function aplicarCuerpo(cuerpo, [px, py]) {
  const { x, y, giro = 0, mira = 1, anchoEscala = 1, altoEscala = 1 } = cuerpo;
  const sx = px * mira * anchoEscala;
  const sy = py * altoEscala;
  const c = Math.cos(giro);
  const s = Math.sin(giro);
  return [x + sx * c - sy * s, y + sx * s + sy * c];
}

// Forma del cuerpo (un frijol redondeado) medida desde su centro: el lomo abajo colgado y arriba en tierra.
export function formaCuerpo({ largo, alto }, lomoAbajo = true) {
  const a = largo / 2;
  const b = alto / 2;
  // El lado de la barriga es un poco más plano que el del lomo.
  const barriga = lomoAbajo ? -b : b;
  const lomo = lomoAbajo ? b * 1.06 : -b * 1.06;
  const r = (n) => Math.round(n * 100) / 100;
  return [
    `M${r(-a)} 0`,
    `C${r(-a)} ${r(barriga * 0.75)} ${r(-a * 0.62)} ${r(barriga)} ${r(-a * 0.06)} ${r(barriga)}`,
    `C${r(a * 0.48)} ${r(barriga)} ${r(a)} ${r(barriga * 0.82)} ${r(a)} 0`,
    `C${r(a)} ${r(lomo * 0.8)} ${r(a * 0.52)} ${r(lomo)} ${r(-a * 0.04)} ${r(lomo)}`,
    `C${r(-a * 0.62)} ${r(lomo)} ${r(-a)} ${r(lomo * 0.74)} ${r(-a)} 0Z`,
  ].join('');
}
