// Pausa paseante animado: dibuja a Pausa en estilo plano (sin contornos) dentro de un <svg> y lo mueve como
// un perezoso de verdad: colgado de la barra superior avanza mano tras mano; en tierra se arrastra con las garras.
// En cada cuadro se recalculan hombros, brazos, manos, cabeza y bufanda desde el mismo esqueleto, así ninguna
// parte queda suelta. No depende de React: el componente le pasa el tiempo (ticker de GSAP) y le pide acciones.
import {
  ESQUELETOS, ORDEN_PASOS, PAREJAS_AL_GIRAR, aplicarCuerpo, casasPara, entrando, formaCuerpo, lerp, limitar, mezcla,
  planificarAcomodo, planificarMarcha, saliendo, suave, trazoExtremidad,
} from './pausaMarcha.js';

const NS = 'http://www.w3.org/2000/svg';
// Paleta de Pausa en estilo plano: el pelo un poco más claro que el gris de marca para que se lea sin contorno.
export const COLORES_PAUSA = {
  pelo: '#7F88A9', peloOscuro: '#5D6687', peloClaro: '#A9B1CF', cara: '#EAEEFF', tinta: '#181B3E',
  lima: '#C5EF6A', limaHonda: '#9CC746', naranja: '#F0591A', blanco: '#FFFFFF',
};
const C = COLORES_PAUSA;
const NOMBRES = ['piernaLejos', 'brazoLejos', 'piernaCerca', 'brazoCerca'];
// Expresiones: qué ojos, boca, cejas y rubor lleva cada una.
const CARAS = {
  curioso: { ojos: 'abiertos', boca: 'sonrisaAbierta', mejillas: 0.4 },
  feliz: { ojos: 'felices', boca: 'sonrisa', mejillas: 0.9 },
  molesto: { ojos: 'entrecerrados', boca: 'recta', cejas: 'molesto', mejillas: 0.4 },
  enojado: { ojos: 'abiertos', tamano: 0.86, boca: 'triste', cejas: 'enojado', mejillas: 0.75 },
  tapado: { ojos: 'cerrados', boca: 'ondulada', mejillas: 0.6 },
  bostezo: { ojos: 'cerrados', boca: 'bostezo', mejillas: 0.4 },
  dormido: { ojos: 'cerrados', boca: 'dormido', mejillas: 0.4 },
};
const BOCAS = {
  sonrisaAbierta: 'M-4.6 13.4Q0 19.6 4.6 13.4Z',
  sonrisa: 'M-5.2 13.2Q0 19 5.2 13.2',
  recta: 'M-4.2 15.2H4.2',
  triste: 'M-4.6 16.8Q0 12.2 4.6 16.8',
  ondulada: 'M-5.4 15.4q1.8 -2 3.6 0t3.6 0t3.6 0',
  dormido: 'M-2.8 14.4Q0 16.2 2.8 14.4',
};
const CEJAS = { molesto: 'M-14.5 -7.2L-5.5 -5.2M14.5 -7.2L5.5 -5.2', enojado: 'M-14.5 -9.4L-4.8 -4.4M14.5 -9.4L4.8 -4.4' };
const OJO = { x: 9.6, y: 1, radio: 4.2, pupila: 2.3 };

const r2 = (n) => Math.round(n * 100) / 100;
const grados = (radianes) => (radianes * 180) / Math.PI;
const azarEntre = (minimo, maximo) => minimo + Math.random() * (maximo - minimo);

function crear(padre, etiqueta, atributos = {}) {
  const elemento = document.createElementNS(NS, etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) elemento.setAttribute(clave, String(valor));
  if (padre) padre.appendChild(elemento);
  return elemento;
}

// Pata: almohadilla redonda con tres garras curvas. Medida desde su centro, con las garras hacia arriba.
function crearPata(padre, color) {
  const grupo = crear(padre, 'g', { 'data-parte': 'pata' });
  crear(grupo, 'ellipse', { cx: 0, cy: 0, rx: 7.2, ry: 6.3, fill: color });
  crear(grupo, 'path', {
    class: 'pausa-garras', d: 'M-4.4 -3.6q-0.6 -6.2 3.6 -8.4M-0.4 -5q-0.4 -6.4 4 -8.4M3.6 -3.6q0.2 -5.6 4.2 -7.2',
    fill: 'none', 'stroke-width': 2, 'stroke-linecap': 'round', style: 'stroke: var(--tinta, #181B3E)',
  });
  return grupo;
}

// Construye el dibujo de Pausa para un modo («colgado» o «tierra») dentro del svg y devuelve sus partes.
function construirDibujo(svg, esq, modo) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const { x, y, ancho, alto } = esq.vista;
  svg.setAttribute('viewBox', `${x} ${y} ${ancho} ${alto}`);
  const raiz = crear(svg, 'g', { 'data-parte': 'pausa' });
  const partes = { raiz, extremidades: {} };
  if (modo === 'tierra') partes.sombra = crear(raiz, 'ellipse', { cx: 0, cy: esq.suelo + 1, rx: 64, ry: 4.6, fill: C.tinta, opacity: 0.13 });
  partes.lejos = crear(raiz, 'g', { 'data-parte': 'lejos' });
  partes.cuerpo = crear(raiz, 'g', { 'data-parte': 'cuerpo' });
  partes.cerca = crear(raiz, 'g', { 'data-parte': 'cerca' });
  partes.bufanda = crear(raiz, 'g', { 'data-parte': 'bufanda' });
  partes.cabeza = crear(raiz, 'g', { 'data-parte': 'cabeza' });
  partes.frente = crear(raiz, 'g', { 'data-parte': 'frente' });
  partes.zetas = crear(raiz, 'g', { 'data-parte': 'zetas', fill: 'none', stroke: C.peloOscuro, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

  // Brazos y patas: los del lado lejano van detrás del cuerpo y un tono más oscuros.
  for (const nombre of NOMBRES) {
    const parte = esq.extremidades[nombre];
    const color = parte.lado === 'lejos' ? C.peloOscuro : C.pelo;
    const grupo = crear(parte.lado === 'lejos' ? partes.lejos : partes.cerca, 'g', { 'data-extremidad': nombre });
    const trazo = crear(grupo, 'path', { fill: 'none', stroke: color, 'stroke-width': parte.grosor, 'stroke-linecap': 'round' });
    const pata = crearPata(grupo, color);
    partes.extremidades[nombre] = { grupo, trazo, pata, capa: parte.lado === 'lejos' ? partes.lejos : partes.cerca };
  }

  // Cuerpo: un frijol de pelo; colgado, la barriga mira a la barra y el lomo al suelo.
  const lomoAbajo = modo === 'colgado';
  crear(partes.cuerpo, 'path', { d: formaCuerpo(esq.cuerpo, lomoAbajo), fill: C.pelo });
  // Mechones del lomo, en un tono apenas más oscuro (sin contorno).
  crear(partes.cuerpo, 'path', lomoAbajo
    ? { d: 'M-42 17q5 5 10 1M-22 21q5 5 10 1M-2 22q5 5 10 1', fill: 'none', stroke: C.peloOscuro, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.45 }
    : { d: 'M-40 -14q5 -5 10 -1M-20 -18q5 -5 10 -1M0 -19q5 -5 10 -1', fill: 'none', stroke: C.peloOscuro, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.45 });

  // Bufanda lima: la banda rodea el cuello (justo detrás de la cabeza) y la punta cuelga del nudo.
  const { x: nx, y: ny } = esq.cuello;
  const altoBanda = esq.cuerpo.alto * 0.92;
  crear(partes.bufanda, 'rect', { x: nx - 6, y: ny - altoBanda / 2, width: 12, height: altoBanda, rx: 6, fill: C.lima, transform: `rotate(-8 ${nx} ${ny})` });
  const nudo = { x: nx + 2, y: ny + altoBanda / 2 - 4 };
  partes.colaBufanda = crear(partes.bufanda, 'g', {});
  crear(partes.colaBufanda, 'path', { d: `M${nudo.x - 2} ${nudo.y}l-6 16l6 1.5l4 -16z`, fill: C.limaHonda });
  crear(partes.colaBufanda, 'path', { d: `M${nudo.x + 1} ${nudo.y}l3 18l6 -1l-3 -17z`, fill: C.lima });
  crear(partes.bufanda, 'circle', { cx: nudo.x, cy: nudo.y, r: 5, fill: C.lima });
  partes.nudo = nudo;

  // Cabeza: pelo, mechón, antifaz claro con las manchas oscuras de Pausa, ojos, nariz, boca y rubor.
  const cab = partes.cabeza;
  crear(cab, 'path', { d: 'M-8 -24.5Q-5.5 -33.5 -1 -26.4Q2.4 -34.5 6.8 -25.6Z', fill: C.pelo });
  crear(cab, 'circle', { cx: 0, cy: 0, r: esq.cabeza.radio, fill: C.pelo });
  crear(cab, 'ellipse', { cx: 0, cy: 4, rx: 21.5, ry: 18, fill: C.cara });
  crear(cab, 'ellipse', { cx: -OJO.x, cy: OJO.y + 0.6, rx: 9.6, ry: 6.2, fill: C.tinta, transform: `rotate(-22 ${-OJO.x} ${OJO.y})` });
  crear(cab, 'ellipse', { cx: OJO.x, cy: OJO.y + 0.6, rx: 9.6, ry: 6.2, fill: C.tinta, transform: `rotate(22 ${OJO.x} ${OJO.y})` });
  partes.ojos = crear(cab, 'g', { 'data-parte': 'ojos' });
  partes.blancos = [-1, 1].map((lado) => crear(partes.ojos, 'circle', { cx: lado * OJO.x, cy: OJO.y, r: OJO.radio, fill: C.blanco }));
  partes.pupilas = [-1, 1].map((lado) => crear(partes.ojos, 'circle', { cx: lado * OJO.x, cy: OJO.y, r: OJO.pupila, fill: C.tinta }));
  // Párpados a media altura (molestia): media luna del color de la mancha sobre la mitad de arriba del ojo.
  partes.parpados = crear(partes.ojos, 'path', {
    d: [-1, 1].map((lado) => `M${lado * OJO.x - OJO.radio - 0.4} ${OJO.y + 0.3}A${OJO.radio + 0.4} ${OJO.radio + 0.4} 0 0 1 ${lado * OJO.x + OJO.radio + 0.4} ${OJO.y + 0.3}Z`).join(''),
    fill: C.tinta, display: 'none',
  });
  partes.cerrados = crear(cab, 'path', {
    d: [-1, 1].map((lado) => `M${lado * OJO.x - 3.6} ${OJO.y + 0.6}Q${lado * OJO.x} ${OJO.y + 3.8} ${lado * OJO.x + 3.6} ${OJO.y + 0.6}`).join(''),
    fill: 'none', stroke: C.cara, 'stroke-width': 1.7, 'stroke-linecap': 'round', display: 'none',
  });
  partes.felices = crear(cab, 'path', {
    d: [-1, 1].map((lado) => `M${lado * OJO.x - 3.6} ${OJO.y + 2}Q${lado * OJO.x} ${OJO.y - 2.6} ${lado * OJO.x + 3.6} ${OJO.y + 2}`).join(''),
    fill: 'none', stroke: C.blanco, 'stroke-width': 1.9, 'stroke-linecap': 'round', display: 'none',
  });
  partes.cejas = crear(cab, 'path', { d: '', fill: 'none', stroke: C.tinta, 'stroke-width': 2.1, 'stroke-linecap': 'round', display: 'none' });
  crear(cab, 'ellipse', { cx: 0, cy: 9.6, rx: 3.9, ry: 2.7, fill: C.tinta });
  partes.boca = crear(cab, 'path', { d: BOCAS.sonrisaAbierta, fill: C.tinta, stroke: C.tinta, 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  partes.bocaAbierta = crear(cab, 'ellipse', { cx: 0, cy: 15.6, rx: 3.4, ry: 1, fill: C.tinta, display: 'none' });
  partes.mejillas = [-1, 1].map((lado) => crear(cab, 'ellipse', { cx: lado * 14.8, cy: 11, rx: 4.2, ry: 2.5, fill: C.naranja, opacity: 0.4 }));

  // «z» de dormir, dibujadas con trazos.
  partes.zeta = [0, 1, 2].map((indice) => crear(partes.zetas, 'path', { d: `M0 0h${5 + indice}l-${5 + indice} ${6 + indice}h${5 + indice}`, opacity: 0 }));
  return partes;
}

// Crea a Pausa animado en «svg». x es la izquierda del dibujo en píxeles; «escala», píxeles por unidad del dibujo.
// alMover(x) avisa en cada cuadro dónde debe quedar el contenedor para que las manos agarradas no se muevan.
export function crearPausaAnimada(svg, opciones = {}) {
  const alMover = opciones.alMover ?? (() => {});
  const quieto = Boolean(opciones.quieto);
  let modo = opciones.modo ?? 'colgado';
  let esq = ESQUELETOS[modo];
  let escala = opciones.escala ?? 0.8;
  let mira = opciones.mira ?? -1; // hacia dónde mira al terminar de girar
  let miraActual = mira;
  let cuerpoX = 0; // centro del cuerpo, en unidades del dibujo medidas desde el borde izquierdo de la página
  let manos = {};
  let partes = null;

  // Tareas en fila: cada una, al empezar, devuelve pasos o un giro. «actual» es la que está corriendo.
  let cola = [];
  let actual = null;
  let alLlegar = null;
  let pausado = false;
  let tiempo = 0;
  let pose = 'curioso';
  let poseDesde = 0;
  let tapado = 0; // 0 = mano en la barra; 1 = mano sobre los ojos
  let reaccion = null;
  let puntero = null;
  const ojos = { x: 0, y: 0, objetivoX: 0, objetivoY: 0, proximaMirada: 1.5, parpadeo: -1, proximoParpadeo: 2.5, doble: false, abiertos: 1 };
  const cola0 = { angulo: 0, velocidad: 0 };
  let velocidadPrevia = 0;
  let pasoActual = null; // { paso, t }

  const izquierda = () => (cuerpoX + esq.vista.x) * escala;

  function reposo() {
    const casas = casasPara(esq, mira);
    manos = Object.fromEntries(NOMBRES.map((nombre) => [nombre, { x: cuerpoX + casas[nombre], alzado: 0, curva: 0 }]));
    miraActual = mira;
  }

  function construir() {
    partes = construirDibujo(svg, esq, modo);
    svg.setAttribute('data-modo', modo);
    aplicarPose(pose, true);
  }

  function ubicar(xPx) {
    cuerpoX = xPx / escala - esq.vista.x;
  }

  // ---------- Tareas: marchar, acomodar y girar ----------
  function tareaMarcha(destino) {
    return () => {
      const pasos = planificarMarcha({
        cuerpo: cuerpoX, destino, manos: Object.fromEntries(NOMBRES.map((n) => [n, manos[n].x])),
        casas: casasPara(esq, mira), zancada: esq.zancada, duracion: esq.paso,
      });
      return { tipo: 'pasos', pasos, indice: 0, t: 0 };
    };
  }
  function tareaAcomodo() {
    return () => ({
      tipo: 'pasos', indice: 0, t: 0,
      pasos: planificarAcomodo({ cuerpo: cuerpoX, manos: Object.fromEntries(NOMBRES.map((n) => [n, manos[n].x])), casas: casasPara(esq, mira), duracion: esq.paso }),
    });
  }
  function tareaGiro(hacia) {
    return () => (hacia === mira ? null : { tipo: 'giro', desde: mira, hacia, t: 0, duracion: 1.1, cambiado: false });
  }

  // Termina el medio paso en curso (nunca deja una mano en el aire) y descarta lo que seguía. Un giro empezado se termina.
  function cortarDespuesDelPaso() {
    if (actual?.tipo === 'pasos') {
      if (actual.t > 0) actual.pasos = actual.pasos.slice(0, actual.indice + 1);
      else actual = null;
    }
    cola = [];
  }

  function caminar(destinoPx, alTerminar) {
    const destino = destinoPx / escala - esq.vista.x;
    cortarDespuesDelPaso();
    alLlegar = alTerminar ?? null;
    if (quieto) {
      ubicar(destinoPx);
      reposo();
      dibujar();
      alMover(izquierda());
      const avisar = alLlegar;
      alLlegar = null;
      avisar?.();
      return;
    }
    const sentido = Math.sign(destino - cuerpoX);
    if (Math.abs(destino - cuerpoX) >= 1 && sentido !== mira) {
      // Para ir hacia el otro lado: acomoda las manos, se da vuelta debajo de ellas y recién ahí avanza.
      cola.push(tareaAcomodo(), () => { const giro = tareaGiro(sentido)(); mira = sentido; return giro; });
    } else {
      cola.push(tareaAcomodo());
    }
    cola.push(tareaMarcha(destino));
  }

  function detener() {
    cortarDespuesDelPaso();
    alLlegar = null;
    if (!quieto) cola.push(tareaAcomodo());
  }

  // ---------- Avance de cada cuadro ----------
  function avanzarTareas(dt) {
    let resto = dt;
    // Una tarea vacía (por ejemplo, un acomodo sin nada que acomodar) se salta en el mismo cuadro.
    for (let vueltas = 0; vueltas < 8 && resto > 0; vueltas += 1) {
      if (!actual) {
        if (!cola.length || pausado || pose === 'tapado' || tapado > 0) break;
        actual = cola.shift()();
        if (!actual || (actual.tipo === 'pasos' && !actual.pasos.length)) {
          actual = null;
          if (!cola.length) terminarViaje();
          continue;
        }
      }
      if (actual.tipo === 'giro') {
        actual.t = Math.min(1, actual.t + resto / actual.duracion);
        resto = 0;
        const e = suave(actual.t);
        miraActual = actual.desde * Math.cos(Math.PI * e);
        if (!actual.cambiado && e >= 0.5) {
          // De frente: lo que era la mano de adelante pasa a ser la de atrás (no se mueve ninguna mano).
          for (const [a, b] of PAREJAS_AL_GIRAR) [manos[a], manos[b]] = [manos[b], manos[a]];
          actual.cambiado = true;
        }
        if (actual.t >= 1) {
          miraActual = actual.hacia;
          actual = null;
          if (!cola.length) terminarViaje();
        }
        continue;
      }
      // Pasos: con «pausado» espera al final del medio paso en curso.
      if (actual.t === 0 && pausado) break;
      const paso = actual.pasos[actual.indice];
      const antes = actual.t;
      actual.t = Math.min(1, actual.t + resto / paso.duracion);
      resto = Math.max(0, resto - (actual.t - antes) * paso.duracion);
      aplicarPaso(paso, actual.t);
      if (actual.t >= 1) {
        manos[paso.extremidad] = { x: paso.hasta, alzado: 0, curva: 0 };
        cuerpoX = paso.cuerpoHasta;
        actual.indice += 1;
        actual.t = 0;
        pasoActual = null;
        if (actual.indice >= actual.pasos.length) {
          actual = null;
          if (!cola.length) terminarViaje();
        }
      }
    }
  }

  function terminarViaje() {
    const avisar = alLlegar;
    alLlegar = null;
    avisar?.();
  }

  // Un instante de un medio paso: el cuerpo avanza y solo la mano que se mueve se despega.
  function aplicarPaso(paso, t) {
    const delantera = paso.extremidad.startsWith('brazo');
    let avance;
    if (modo === 'tierra') avance = delantera ? entrando(t) : saliendo(t); // se jala con los brazos: avanza a tirones
    else avance = mezcla(t);
    cuerpoX = lerp(paso.cuerpoDesde, paso.cuerpoHasta, avance);
    // La mano se suelta un poco después de empezar y se agarra un poco antes de terminar.
    const q = limitar((t - 0.06) / 0.86, 0, 1);
    const largo = Math.abs(paso.hasta - paso.desde);
    const alzado = esq.alzado * Math.sin(Math.PI * q) * (0.55 + 0.45 * Math.min(1, largo / esq.zancada));
    manos[paso.extremidad] = { x: lerp(paso.desde, paso.hasta, suave(q)), alzado, curva: Math.sin(Math.PI * q) };
    pasoActual = { paso, t };
  }

  // ---------- Expresiones ----------
  function aplicarPose(nueva, sinAnimacion = false) {
    const cara = CARAS[nueva] ?? CARAS.curioso;
    if (!partes) return;
    const ver = (elemento, visible) => elemento.setAttribute('display', visible ? 'inline' : 'none');
    ver(partes.ojos, cara.ojos === 'abiertos' || cara.ojos === 'entrecerrados');
    ver(partes.parpados, cara.ojos === 'entrecerrados');
    ver(partes.cerrados, cara.ojos === 'cerrados');
    ver(partes.felices, cara.ojos === 'felices');
    ver(partes.cejas, Boolean(cara.cejas));
    if (cara.cejas) partes.cejas.setAttribute('d', CEJAS[cara.cejas]);
    const bostezo = cara.boca === 'bostezo';
    ver(partes.boca, !bostezo);
    ver(partes.bocaAbierta, bostezo);
    if (!bostezo) {
      partes.boca.setAttribute('d', BOCAS[cara.boca]);
      partes.boca.setAttribute('fill', cara.boca === 'sonrisaAbierta' ? C.tinta : 'none');
    }
    partes.mejillas.forEach((mejilla) => mejilla.setAttribute('opacity', cara.mejillas));
    const tamano = cara.tamano ?? 1;
    partes.blancos.forEach((blanco) => blanco.setAttribute('r', r2(OJO.radio * tamano)));
    partes.pupilas.forEach((pupila) => pupila.setAttribute('r', r2(OJO.pupila * tamano)));
    if (sinAnimacion && quieto) tapado = nueva === 'tapado' ? 1 : 0;
  }

  function setPose(nueva) {
    if (nueva === pose) return;
    pose = nueva;
    poseDesde = tiempo;
    aplicarPose(nueva, true);
    if (quieto) dibujar();
  }

  function reaccionar(tipo) {
    if (quieto) return;
    reaccion = { tipo, desde: tiempo };
  }

  // Mirar al puntero (coordenadas de la ventana) o dejar de hacerlo (null).
  function mirar(clienteX, clienteY) {
    puntero = clienteX == null ? null : { x: clienteX, y: clienteY };
  }

  // Centro y radio de la cabeza en la ventana (para saber si una caricia cae sobre ella).
  function cabezaEnPantalla() {
    const caja = svg.getBoundingClientRect();
    const local = posicionCabeza();
    const factor = caja.width / esq.vista.ancho || 0;
    return { x: caja.left + (local[0] - esq.vista.x) * factor, y: caja.top + (local[1] - esq.vista.y) * factor, radio: esq.cabeza.radio * factor };
  }

  // ---------- Dibujo de cada cuadro ----------
  let estadoCuerpo = null;
  function posicionCabeza() {
    return estadoCuerpo ? aplicarCuerpo({ ...estadoCuerpo, mira: miraActual }, [esq.cabeza.x, esq.cabeza.y]) : [esq.cabeza.x * mira, esq.centro + esq.cabeza.y];
  }

  function calcularCuerpo() {
    const respiro = quieto ? 0 : Math.sin((2 * Math.PI * tiempo) / (pose === 'dormido' ? 4.6 : 3.4));
    const signo = Math.sign(miraActual) || mira;
    let y = esq.centro;
    let giro = quieto ? 0 : signo * 0.012 * Math.sin((2 * Math.PI * tiempo) / 5.5);
    if (pasoActual) {
      const { paso, t } = pasoActual;
      const delantera = paso.extremidad.startsWith('brazo');
      const s = Math.sin(Math.PI * t);
      if (modo === 'colgado') {
        y += 1.6 * s; // con una mano suelta el cuerpo baja un poco
        giro += signo * (delantera ? 0.03 : -0.02) * s;
      } else {
        y -= (delantera ? 1 : 2.2) * s; // al jalarse con los brazos el cuerpo se despega un poco del suelo
        giro += signo * (delantera ? -0.012 : 0.01) * s;
      }
    }
    if (actual?.tipo === 'giro') y -= (modo === 'colgado' ? 3 : 2) * Math.sin(Math.PI * actual.t);
    // Reacciones breves: meneo feliz o sacudida de molestia.
    if (reaccion) {
      const t = tiempo - reaccion.desde;
      if (reaccion.tipo === 'caricia' && t < 1.2) giro += signo * 0.05 * Math.sin(t * 16) * (1 - t / 1.2);
      if (reaccion.tipo === 'molestia' && t < 0.7) giro += 0.035 * Math.sin(t * 30) * (1 - t / 0.7);
    }
    // Al darse vuelta el cuerpo se angosta hasta un tercio (de frente) y no más: nunca queda como una raya.
    const piso = Math.max(Math.abs(miraActual), 0.46) * signo;
    return { x: 0, y, giro, mira: piso, anchoEscala: 1 - 0.006 * respiro, altoEscala: 1 + 0.02 * respiro };
  }

  function inclinacionCabeza() {
    const signo = Math.sign(miraActual) || mira;
    let angulo = signo * 5;
    if (!quieto) angulo += 3 * Math.sin((2 * Math.PI * tiempo) / 6.5);
    if (pasoActual) angulo += signo * 2 * Math.sin(2 * Math.PI * pasoActual.t);
    if (pose === 'dormido') angulo = signo * 12;
    if (pose === 'bostezo') angulo -= signo * 8 * Math.min(1, (tiempo - poseDesde) / 0.6);
    if (reaccion) {
      const t = tiempo - reaccion.desde;
      if (reaccion.tipo === 'curiosidad' && t < 1.4) angulo += signo * 14 * Math.sin(Math.PI * Math.min(1, t / 1.4));
      if (reaccion.tipo === 'molestia' && t < 0.7) angulo += 7 * Math.sin(t * 26) * (1 - t / 0.7);
    }
    return angulo;
  }

  function actualizarOjos(dt) {
    if (quieto) return;
    // Mirada: hacia el puntero si está cerca; si no, a donde va o a cualquier lado de vez en cuando.
    ojos.proximaMirada -= dt;
    const cabeza = cabezaEnPantalla();
    if (puntero && cabeza.radio > 0 && Math.hypot(puntero.x - cabeza.x, puntero.y - cabeza.y) < 360) {
      const dx = puntero.x - cabeza.x;
      const dy = puntero.y - cabeza.y;
      const largo = Math.hypot(dx, dy) || 1;
      ojos.objetivoX = (dx / largo) * Math.min(1, largo / 60);
      ojos.objetivoY = (dy / largo) * Math.min(1, largo / 60);
    } else if (actual) {
      ojos.objetivoX = actual.tipo === 'giro' ? 0 : (Math.sign(miraActual) || mira) * 0.85;
      ojos.objetivoY = modo === 'colgado' ? 0.15 : 0.3;
    } else if (ojos.proximaMirada <= 0) {
      const opciones = [[0, 0], [0, 0.2], [-0.9, 0.1], [0.9, 0.1], [-0.6, -0.6], [0.6, -0.6], [0, 0.8]];
      [ojos.objetivoX, ojos.objetivoY] = opciones[Math.floor(Math.random() * opciones.length)];
      ojos.proximaMirada = azarEntre(1.4, 3.6);
    }
    // Movimiento rápido de los ojos (como un vistazo), sin saltos.
    const k = 1 - Math.exp(-dt * 22);
    ojos.x += (ojos.objetivoX - ojos.x) * k;
    ojos.y += (ojos.objetivoY - ojos.y) * k;
    // Parpadeo cada pocos segundos; a veces doble (el segundo llega enseguida).
    ojos.proximoParpadeo -= dt;
    if (ojos.parpadeo < 0 && ojos.proximoParpadeo <= 0) ojos.parpadeo = 0;
    if (ojos.parpadeo >= 0) {
      ojos.parpadeo += dt;
      const t = ojos.parpadeo / 0.2;
      ojos.abiertos = t < 0.4 ? 1 - t / 0.4 : t < 0.55 ? 0 : Math.min(1, (t - 0.55) / 0.45);
      if (t >= 1) {
        ojos.abiertos = 1;
        ojos.parpadeo = -1;
        const doble = !ojos.doble && Math.random() < 0.2;
        ojos.doble = doble;
        ojos.proximoParpadeo = doble ? 0.12 : azarEntre(2.6, 6);
      }
    }
  }

  // Resorte de la punta de la bufanda: se mece con los cambios de velocidad del cuerpo.
  let xPrevio = null;
  function actualizarBufanda(dt) {
    if (quieto || dt <= 0) return;
    const velocidad = xPrevio == null ? 0 : (cuerpoX - xPrevio) / dt;
    xPrevio = cuerpoX;
    const aceleracion = limitar((velocidad - velocidadPrevia) / dt, -400, 400);
    velocidadPrevia = velocidad;
    cola0.velocidad += (-28 * cola0.angulo - 3.2 * cola0.velocidad - aceleracion * 0.004) * dt;
    cola0.angulo = limitar(cola0.angulo + cola0.velocidad * dt, -0.45, 0.45);
  }

  function dibujar() {
    if (!partes) return;
    const cuerpo = calcularCuerpo();
    estadoCuerpo = cuerpo;
    const signo = Math.sign(miraActual) || mira;
    partes.cuerpo.setAttribute('transform', `translate(${r2(cuerpo.x)} ${r2(cuerpo.y)}) rotate(${r2(grados(cuerpo.giro))}) scale(${r2(cuerpo.mira * cuerpo.anchoEscala)} ${r2(cuerpo.altoEscala)})`);
    // Cabeza y bufanda siguen el giro completo: de frente quedan al centro y se ve la cara.
    const continuo = { ...cuerpo, mira: Math.abs(miraActual) < 0.05 ? 0.05 * signo : miraActual };
    partes.bufanda.setAttribute('transform', `translate(${r2(cuerpo.x)} ${r2(cuerpo.y)}) rotate(${r2(grados(cuerpo.giro))}) scale(${r2(continuo.mira * cuerpo.anchoEscala)} ${r2(cuerpo.altoEscala)})`);
    // La punta cuelga hacia abajo aunque el cuerpo se incline, y se mece con el resorte.
    const anguloCola = grados(cola0.angulo) * signo - grados(cuerpo.giro) * signo;
    partes.colaBufanda.setAttribute('transform', `rotate(${r2(anguloCola)} ${partes.nudo.x} ${partes.nudo.y})`);
    if (partes.sombra) partes.sombra.setAttribute('transform', `scale(${r2(Math.max(0.5, Math.abs(cuerpo.mira)))} 1)`);

    // Cabeza pegada al cuello; nunca se aplana al girar (de frente se ve la cara).
    // De frente (a mitad del giro) la cabeza baja un poco para que se vea el cuerpo detrás.
    const deFrente = actual?.tipo === 'giro' ? Math.sin(Math.PI * suave(actual.t)) : 0;
    const [hx, hy0] = aplicarCuerpo(continuo, [esq.cabeza.x, esq.cabeza.y]);
    const hy = hy0 + deFrente * (modo === 'colgado' ? 12 : 4);
    partes.cabeza.setAttribute('transform', `translate(${r2(hx)} ${r2(hy)}) rotate(${r2(inclinacionCabeza())})`);
    // Ojos: pupilas que miran y párpados que parpadean (escala vertical sobre la línea de los ojos).
    const abiertos = quieto ? 1 : ojos.abiertos;
    partes.ojos.setAttribute('transform', `translate(0 ${OJO.y}) scale(1 ${r2(Math.max(0.08, abiertos))}) translate(0 ${-OJO.y})`);
    // Al tocarlo abre grandes los ojos un momento.
    const t = reaccion ? tiempo - reaccion.desde : 9;
    const sorpresa = reaccion?.tipo === 'curiosidad' && t < 1.2 ? 1 + 0.22 * Math.sin(Math.PI * Math.min(1, t / 1.2)) : 1;
    const tamano = (CARAS[pose]?.tamano ?? 1) * sorpresa;
    partes.blancos.forEach((blanco) => blanco.setAttribute('r', r2(OJO.radio * tamano)));
    partes.pupilas.forEach((pupila, indice) => {
      pupila.setAttribute('r', r2(OJO.pupila * tamano));
      pupila.setAttribute('cx', r2((indice ? 1 : -1) * OJO.x + ojos.x * 1.6));
      pupila.setAttribute('cy', r2(OJO.y + ojos.y * 1.4));
    });
    // Bostezo: la boca se abre despacio y se cierra.
    if (pose === 'bostezo') {
      const t = tiempo - poseDesde;
      const apertura = quieto ? 1 : Math.min(1, t / 0.6) * (t > 2 ? Math.max(0, 1 - (t - 2) / 0.4) : 1);
      partes.bocaAbierta.setAttribute('ry', r2(1 + 4.4 * apertura));
    }
    dibujarZetas();

    // Brazos y patas: del hombro (pegado al cuerpo) a la mano (fija en la barra o en el suelo).
    for (const nombre of NOMBRES) {
      const parte = esq.extremidades[nombre];
      const elementos = partes.extremidades[nombre];
      const raiz = aplicarCuerpo(cuerpo, parte.raiz);
      let mano = [manos[nombre].x - cuerpoX, esq.agarre + (modo === 'colgado' ? 1 : -1) * manos[nombre].alzado];
      let garras = parte.garras + (modo === 'colgado' ? -28 : -20) * manos[nombre].curva;
      let escalaPata = [cuerpo.mira, 1];
      if (nombre === 'brazoCerca' && tapado > 0) {
        // Se tapa los ojos: la mano va de la barra a la cara siguiendo un arco.
        const e = suave(tapado);
        const cara = [hx, hy + 1];
        mano = [lerp(mano[0], cara[0], e) + signo * 12 * Math.sin(Math.PI * e), lerp(mano[1], cara[1], e)];
        garras = lerp(garras, 0, e);
        escalaPata = [cuerpo.mira * lerp(1, 2.3, e), lerp(1, 1.25, e)];
      }
      const dobla = [parte.dobla[0] * signo, parte.dobla[1]];
      elementos.trazo.setAttribute('d', trazoExtremidad(raiz, mano, parte.largo * cuerpo.altoEscala, dobla).d);
      elementos.pata.setAttribute('transform', `translate(${r2(mano[0])} ${r2(mano[1])}) scale(${r2(escalaPata[0])} ${r2(escalaPata[1])}) rotate(${r2(garras)})`);
    }
    // La mano que tapa la cara va delante de la cabeza.
    const brazo = partes.extremidades.brazoCerca;
    const capa = tapado > 0 ? partes.frente : brazo.capa;
    if (brazo.grupo.parentNode !== capa) capa.appendChild(brazo.grupo);
  }

  function dibujarZetas() {
    const dormido = pose === 'dormido';
    const [hx, hy] = posicionCabeza();
    const signo = Math.sign(miraActual) || mira;
    partes.zeta.forEach((zeta, indice) => {
      if (!dormido) {
        zeta.setAttribute('opacity', 0);
        return;
      }
      const ciclo = quieto ? (indice + 1) / 4 : ((tiempo - poseDesde) / 2.4 + indice / 3) % 1;
      const x = hx + signo * (18 + indice * 4 + ciclo * 10);
      const y = hy - esq.cabeza.radio - 2 - ciclo * 22;
      zeta.setAttribute('transform', `translate(${r2(x)} ${r2(y)})`);
      zeta.setAttribute('opacity', r2(quieto ? 0.8 : Math.sin(Math.PI * ciclo)));
    });
  }

  function actualizar(dt) {
    if (!partes) return;
    const paso = limitar(dt, 0, 0.1);
    tiempo += paso;
    if (!quieto) {
      avanzarTareas(paso);
      // La mano que tapa la cara sube o baja en medio segundo.
      const objetivo = pose === 'tapado' && !actual ? 1 : 0;
      tapado = limitar(tapado + (objetivo ? 1 : -1) * (paso / 0.5), 0, 1);
      actualizarOjos(paso);
      actualizarBufanda(paso);
    }
    dibujar();
    alMover(izquierda());
  }

  // Vuelve a empezar en reposo (al cambiar el tamaño de la ventana o de modo).
  function reiniciar({ escala: nuevaEscala = escala, x, modo: nuevoModo = modo, mira: nuevaMira = mira } = {}) {
    const izquierdaActual = x ?? izquierda();
    cortarDespuesDelPaso();
    actual = null;
    pasoActual = null;
    alLlegar = null;
    escala = nuevaEscala;
    mira = nuevaMira;
    if (nuevoModo !== modo) {
      modo = nuevoModo;
      esq = ESQUELETOS[modo];
      construir();
    }
    ubicar(izquierdaActual);
    reposo();
    // El resorte de la bufanda empieza quieto: si no, tomaría el salto de lugar como un tirón.
    xPrevio = null;
    velocidadPrevia = 0;
    cola0.angulo = 0;
    cola0.velocidad = 0;
    tapado = pose === 'tapado' && quieto ? 1 : 0;
    dibujar();
    alMover(izquierda());
  }

  // Inicio.
  construir();
  ubicar(opciones.x ?? 0);
  reposo();
  dibujar();

  return {
    actualizar,
    caminar,
    detener,
    pausar: (valor) => { pausado = Boolean(valor); },
    setPose,
    reaccionar,
    mirar,
    reiniciar,
    cabezaEnPantalla,
    dibujar,
    destruir: () => { cola = []; actual = null; alLlegar = null; while (svg.firstChild) svg.removeChild(svg.firstChild); partes = null; },
    get caminando() { return Boolean(actual || cola.length); },
    get x() { return izquierda(); },
    get modo() { return modo; },
    get mira() { return mira; },
    get escala() { return escala; },
    get ancho() { return esq.vista.ancho * escala; },
    get alto() { return esq.vista.alto * escala; },
  };
}

export { ORDEN_PASOS };
