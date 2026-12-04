import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from '../src/Componentes/Layout.jsx';
import Pausa, { ESTADOS_PAUSA_PASEANTE } from '../src/Componentes/Pausa.jsx';
import PausaPaseante from '../src/Componentes/PausaPaseante.jsx';
import { FRASE_DESPIERTA } from '../src/utils/mensajesMascota.js';
import {
  FRASE_PAUSA_SIESTA, FRASES_PAUSA_CARICIA, FRASES_PAUSA_CURIOSIDAD, FRASES_PAUSA_MOLESTIA,
} from '../src/utils/frasesPausa.js';
import {
  REGLAS_PAUSA, alAcariciar, alClic, crearEstadoPausa, elegirDestino, molestiaActual, rutaConPausa,
} from '../src/utils/pausaPaseante.js';
import {
  ESQUELETOS, ORDEN_PASOS, PAREJAS_AL_GIRAR, casasPara, planificarAcomodo, planificarMarcha, puntoCurva, trazoExtremidad,
} from '../src/utils/pausaMarcha.js';
import { crearPausaAnimada } from '../src/utils/pausaAnimada.js';

// Parte A · Pausa paseante: reglas de reacción, rutas donde aparece, la marcha del perezoso y el componente
// con teclado y movimiento reducido.
const sesion = { usuario: { role: 'student', displayName: 'Ana' }, preferencias: {} };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));

beforeEach(() => {
  sesion.usuario = { role: 'student', displayName: 'Ana' };
  sesion.preferencias = { showMascots: true, pausaWalks: true, pausaHiddenToday: false };
  document.documentElement.removeAttribute('data-movimiento');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Clics separados por más de 5 s: siempre curiosidad, nunca molestia.
const clicsTranquilos = (veces, inicio = 0) => {
  let estado = crearEstadoPausa(() => 0.42);
  const frases = [];
  for (let i = 0; i < veces; i += 1) {
    const resultado = alClic(estado, inicio + i * 30000);
    estado = resultado.estado;
    frases.push(resultado.reaccion);
  }
  return { estado, frases };
};

describe('reglas de Pausa paseante', () => {
  it('un clic muestra un dato curioso y no se repite ninguno hasta agotar la lista', () => {
    const total = FRASES_PAUSA_CURIOSIDAD.length;
    const { frases } = clicsTranquilos(total + 1);
    expect(frases[0]).toMatchObject({ tipo: 'curiosidad', pose: 'curioso' });
    const primeraVuelta = frases.slice(0, total).map((reaccion) => reaccion.frase);
    expect(new Set(primeraVuelta).size).toBe(total);
    expect(FRASES_PAUSA_CURIOSIDAD).toContain(frases[total].frase);
  });

  it('los clics rápidos suben la molestia por niveles y la molestia baja sola con el tiempo', () => {
    let estado = crearEstadoPausa();
    const reacciones = [];
    for (let i = 0; i < 8; i += 1) {
      const resultado = alClic(estado, 1000 + i * 500);
      estado = resultado.estado;
      reacciones.push(resultado.reaccion);
    }
    expect(reacciones.slice(0, 3).every((reaccion) => reaccion.tipo === 'curiosidad')).toBe(true);
    expect(reacciones[3]).toMatchObject({ tipo: 'molestia', nivel: 1, pose: 'molesto' });
    expect(FRASES_PAUSA_MOLESTIA[1]).toContain(reacciones[3].frase);
    expect(reacciones[5]).toMatchObject({ nivel: 2, pose: 'enojado' });
    expect(reacciones[7]).toMatchObject({ nivel: 3, pose: 'tapado', alejarse: true, frase: FRASES_PAUSA_MOLESTIA[3][0] });
    // Nivel 3: no responde durante 10 s.
    expect(alClic(estado, 1000 + 7 * 500 + 2000).reaccion).toBeNull();
    // Después del silencio queda en nivel 2 y baja un nivel cada 20 s sin clics.
    const despues = 1000 + 7 * 500;
    expect(molestiaActual(estado, despues + 1000)).toBe(2);
    expect(molestiaActual(estado, despues + REGLAS_PAUSA.bajaMolestiaMs)).toBe(1);
    expect(molestiaActual(estado, despues + 2 * REGLAS_PAUSA.bajaMolestiaMs)).toBe(0);
    expect(alClic(estado, despues + 3 * REGLAS_PAUSA.bajaMolestiaMs).reaccion.tipo).toBe('curiosidad');
  });

  it('la caricia se dispara una vez por periodo de espera y tres caricias seguidas lo duermen', () => {
    let estado = crearEstadoPausa();
    let resultado = alAcariciar(estado, 0);
    expect(resultado.reaccion).toMatchObject({ tipo: 'caricia', pose: 'feliz', corazones: true, frase: FRASES_PAUSA_CARICIA[0] });
    estado = resultado.estado;
    // Dentro de los 15 s de espera no se repite.
    expect(alAcariciar(estado, 5000).reaccion).toBeNull();
    resultado = alAcariciar(estado, REGLAS_PAUSA.esperaCariciaMs);
    expect(resultado.reaccion.frase).toBe(FRASES_PAUSA_CARICIA[1]);
    resultado = alAcariciar(resultado.estado, 2 * REGLAS_PAUSA.esperaCariciaMs);
    expect(resultado.reaccion).toMatchObject({ tipo: 'siesta', pose: 'dormido', frase: FRASE_PAUSA_SIESTA });
    // Dormido no recibe caricias; un clic lo despierta.
    expect(alAcariciar(resultado.estado, 2 * REGLAS_PAUSA.esperaCariciaMs + 20000).reaccion).toBeNull();
    const despierta = alClic(resultado.estado, 2 * REGLAS_PAUSA.esperaCariciaMs + 1000);
    expect(despierta.reaccion).toMatchObject({ tipo: 'despierta', frase: FRASE_DESPIERTA });
  });

  it('aparece en las páginas generales de quien estudia, nunca en pantallas de concentración', () => {
    for (const ruta of ['/estudiante/inicio', '/estudiante/cursos', '/estudiante/cursos/4', '/estudiante/cursos/4/parejas/9',
      '/estudiante/progreso', '/estudiante/actividad', '/estudiante/plan', '/aprendiz/inicio', '/aprendiz/cursos/7']) {
      expect(rutaConPausa(ruta)).toBe(true);
    }
    for (const ruta of ['/estudiante/evaluaciones/3', '/estudiante/resultados/8', '/estudiante/cursos/4/quizzes/2',
      '/estudiante/cursos/4/racha', '/estudiante/cursos/4/diagnostico', '/estudiante/tutor/4', '/estudiante/lecciones/5',
      '/estudiante/tareas/2', '/aprendiz/lecciones/5', '/aprendiz/pagos', '/aprendiz/evaluaciones/1', '/docente/inicio', '/admin/usuarios']) {
      expect(rutaConPausa(ruta)).toBe(false);
    }
  });

  it('al elegir dónde detenerse esquiva lo ocupado y, si se aleja, va al punto libre más lejano', () => {
    const zonas = [[0, 300], [500, 700]];
    for (let i = 0; i < 20; i += 1) {
      const x = elegirDestino({ desde: 320, minimo: 0, maximo: 900, ancho: 100, zonas, distanciaMinima: 0, azar: () => i / 20 });
      expect(zonas.every(([inicio, fin]) => x + 100 <= inicio || x >= fin)).toBe(true);
    }
    expect(elegirDestino({ desde: 320, minimo: 0, maximo: 900, ancho: 100, zonas, lejos: true })).toBe(900);
    // Sin lugar libre se queda donde está.
    expect(elegirDestino({ desde: 50, minimo: 0, maximo: 200, ancho: 100, zonas: [[0, 400]] })).toBe(50);
  });
});

describe('marcha del perezoso (plan de pasos)', () => {
  const enCasa = (esqueleto, cuerpo, mira) => {
    const casas = casasPara(esqueleto, mira);
    return Object.fromEntries(Object.keys(casas).map((nombre) => [nombre, cuerpo + casas[nombre]]));
  };

  it('en cada medio paso se mueve una sola mano, ninguna salta y todas terminan en su casa justo en el destino', () => {
    for (const modo of ['colgado', 'tierra']) {
      const esqueleto = ESQUELETOS[modo];
      for (const distancia of [84, -56, 10, 300, -3]) {
        const mira = Math.sign(distancia);
        const casas = casasPara(esqueleto, mira);
        const manos = enCasa(esqueleto, 100, mira);
        const pasos = planificarMarcha({ cuerpo: 100, destino: 100 + distancia, manos, casas, zancada: esqueleto.zancada, duracion: esqueleto.paso });
        expect(pasos.length % 4).toBe(0);
        let cuerpo = 100;
        pasos.forEach((paso, indice) => {
          // Marcha diagonal: brazo, pierna del otro lado, el otro brazo, la otra pierna.
          expect(paso.extremidad).toBe(ORDEN_PASOS[indice % 4]);
          // La mano sale de donde estaba agarrada (sin saltos) y el cuerpo sigue desde donde quedó.
          expect(paso.desde).toBeCloseTo(manos[paso.extremidad], 9);
          expect(paso.cuerpoDesde).toBeCloseTo(cuerpo, 9);
          // Avanza hacia el destino, nunca hacia atrás.
          expect(Math.sign(paso.cuerpoHasta - paso.cuerpoDesde) * mira).toBeGreaterThanOrEqual(0);
          manos[paso.extremidad] = paso.hasta;
          cuerpo = paso.cuerpoHasta;
          // Ninguna mano queda demasiado lejos de su lugar respecto del cuerpo (brazos razonables).
          for (const nombre of ORDEN_PASOS) expect(Math.abs(manos[nombre] - (cuerpo + casas[nombre]))).toBeLessThan(esqueleto.zancada * 0.8);
        });
        expect(cuerpo).toBeCloseTo(100 + distancia, 9);
        for (const nombre of ORDEN_PASOS) expect(manos[nombre]).toBeCloseTo(100 + distancia + casas[nombre], 9);
      }
    }
    expect(planificarMarcha({ cuerpo: 5, destino: 5, manos: {}, casas: {}, zancada: 40, duracion: 1 })).toEqual([]);
  });

  it('tras detenerse a medio camino acomoda las manos una por una, sin mover el cuerpo', () => {
    const esqueleto = ESQUELETOS.colgado;
    const casas = casasPara(esqueleto, 1);
    const manos = { ...enCasa(esqueleto, 0, 1), brazoCerca: casas.brazoCerca + 15, piernaLejos: casas.piernaLejos - 9 };
    const pasos = planificarAcomodo({ cuerpo: 0, manos, casas, duracion: 1 });
    expect(pasos.map((paso) => paso.extremidad)).toEqual(['brazoCerca', 'piernaLejos']);
    for (const paso of pasos) {
      expect(paso.cuerpoDesde).toBe(paso.cuerpoHasta);
      expect(paso.hasta).toBeCloseTo(casas[paso.extremidad], 9);
    }
  });

  it('brazo y pierna del mismo lado son simétricos: al darse vuelta cada mano cae en la casa de la otra', () => {
    for (const esqueleto of Object.values(ESQUELETOS)) {
      for (const [brazo, pierna] of PAREJAS_AL_GIRAR) {
        const a = esqueleto.extremidades[brazo];
        const b = esqueleto.extremidades[pierna];
        expect(a.raiz[0]).toBe(-b.raiz[0]);
        expect(a.raiz[1]).toBe(b.raiz[1]);
        expect(a.casa).toBe(-b.casa);
        expect(a.largo).toBe(b.largo);
        expect(a.lado).toBe(b.lado);
      }
    }
  });

  it('el trazo de cada brazo empieza en el hombro y termina en la mano; solo se curva si sobra largo', () => {
    const hombro = [10, 70];
    const mano = [14, 4];
    const curvo = trazoExtremidad(hombro, mano, 80, [-1, 0]);
    expect(curvo.d.startsWith('M10 70Q')).toBe(true);
    expect(curvo.d.endsWith(' 14 4')).toBe(true);
    expect(puntoCurva(hombro, curvo.control, mano, 0)).toEqual(hombro);
    expect(puntoCurva(hombro, curvo.control, mano, 1)).toEqual(mano);
    // El codo sale hacia el lado pedido.
    expect(curvo.control[0]).toBeLessThan((hombro[0] + mano[0]) / 2);
    // Estirado (la mano tan lejos como el largo del brazo) queda recto.
    expect(trazoExtremidad(hombro, mano, 60, [-1, 0]).altura).toBe(0);
  });
});

// Simula cuadros del dibujo animado y lee dónde quedaron manos y brazos en la página.
function simular(modo, { x = 600, mira = -1, destino, cuadros = 3000, alCuadro } = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  let izquierda = x;
  const escala = 0.78;
  const animado = crearPausaAnimada(svg, { modo, escala, x, mira, alMover: (valor) => { izquierda = valor; } });
  const vista = ESQUELETOS[modo].vista;
  const leer = () => Object.fromEntries(ORDEN_PASOS.map((nombre) => {
    const grupo = svg.querySelector(`[data-extremidad="${nombre}"]`);
    const [, px, py] = grupo.querySelector('[data-parte="pata"]').getAttribute('transform').match(/translate\(([-\d.]+) ([-\d.]+)\)/).map(Number);
    const trazo = grupo.querySelector('path').getAttribute('d').match(/[-\d.]+/g).map(Number);
    return [nombre, {
      pagina: izquierda + (px - vista.x) * escala, pata: [px, py], fin: trazo.slice(-2), lado: ESQUELETOS[modo].extremidades[nombre].lado,
    }];
  }));
  let llego = false;
  animado.caminar(destino, () => { llego = true; });
  let previo = leer();
  for (let i = 0; i < cuadros && !llego; i += 1) {
    animado.actualizar(1 / 60);
    const ahora = leer();
    alCuadro?.(previo, ahora, animado);
    previo = ahora;
  }
  return { llego, animado, izquierda, svg };
}

describe('Pausa animado (cuadro por cuadro)', () => {
  for (const modo of ['colgado', 'tierra']) {
    it(`${modo}: las manos agarradas no se deslizan y cada brazo sigue pegado a su mano`, () => {
      let movimientos = 0;
      const { llego, animado, izquierda } = simular(modo, {
        destino: 420,
        alCuadro: (previo, ahora) => {
          const moviendose = ORDEN_PASOS.filter((nombre) => Math.abs(ahora[nombre].pagina - previo[nombre].pagina) > 0.05);
          // Como máximo una mano se mueve a la vez; las demás quedan fijas en la pantalla.
          expect(moviendose.length).toBeLessThanOrEqual(1);
          movimientos += moviendose.length;
          for (const nombre of ORDEN_PASOS) {
            // El brazo termina exactamente donde está la pata (nada suelto ni flotando).
            expect(ahora[nombre].fin[0]).toBeCloseTo(ahora[nombre].pata[0], 1);
            expect(ahora[nombre].fin[1]).toBeCloseTo(ahora[nombre].pata[1], 1);
          }
        },
      });
      expect(llego).toBe(true);
      expect(movimientos).toBeGreaterThan(20);
      expect(animado.caminando).toBe(false);
      expect(izquierda).toBeCloseTo(420, 3);
    });
  }

  it('al darse vuelta, el cuerpo gira debajo de las manos y ninguna se suelta', () => {
    let cuadrosDeGiro = 0;
    const cabezaX = (dibujo) => Number(dibujo.querySelector('[data-parte="cabeza"]').getAttribute('transform').match(/translate\(([-\d.]+)/)[1]);
    const { svg } = simular('colgado', {
      mira: -1,
      destino: 640,
      cuadros: 62, // el giro dura 1,1 s (66 cuadros): se revisa solo mientras gira
      alCuadro: (previo, ahora) => {
        cuadrosDeGiro += 1;
        // Las mismas posiciones de manos en la pantalla, cuadro tras cuadro (de cada lado del cuerpo).
        for (const lado of ['cerca', 'lejos']) {
          const posiciones = (mapa) => ORDEN_PASOS.filter((n) => mapa[n].lado === lado).map((n) => mapa[n].pagina).sort((a, b) => a - b);
          posiciones(ahora).forEach((valor, indice) => expect(valor).toBeCloseTo(posiciones(previo)[indice], 1));
        }
      },
    });
    expect(cuadrosDeGiro).toBe(62);
    // Empezó mirando a la izquierda (cabeza a la izquierda del cuerpo) y terminó mirando a la derecha.
    expect(cabezaX(svg)).toBeGreaterThan(30);
  });

  it('cada expresión cambia la cara, y al taparse la mano pasa delante de la cabeza', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const animado = crearPausaAnimada(svg, { x: 300 });
    for (const estado of ESTADOS_PAUSA_PASEANTE) {
      animado.setPose(estado);
      animado.actualizar(0.016);
    }
    animado.setPose('tapado');
    for (let i = 0; i < 60; i += 1) animado.actualizar(1 / 60);
    expect(svg.querySelector('[data-parte="frente"] [data-extremidad="brazoCerca"]')).toBeTruthy();
    animado.setPose('curioso');
    for (let i = 0; i < 60; i += 1) animado.actualizar(1 / 60);
    expect(svg.querySelector('[data-parte="cerca"] [data-extremidad="brazoCerca"]')).toBeTruthy();
  });
});

describe('dibujo y componente', () => {
  it('cada expresión nueva cambia partes del mismo dibujo decorativo', () => {
    for (const estado of ESTADOS_PAUSA_PASEANTE) {
      const { container, unmount } = render(<Pausa estado={estado} rama={false} />);
      const svg = container.querySelector('svg.pausa');
      expect(svg.getAttribute('data-estado')).toBe(estado);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      unmount();
    }
  });

  it('es un botón con nombre: Enter o un clic da un dato, la tecla A es una caricia, y la frase se anuncia', () => {
    vi.useFakeTimers();
    const { container } = render(<PausaPaseante />);
    const boton = screen.getByRole('button', { name: 'Pausa, la mascota. Presiona para interactuar' });
    // El dibujo animado es decorativo y está dentro del botón.
    expect(boton.querySelector('svg.pausa-animada').getAttribute('aria-hidden')).toBe('true');
    expect(boton.querySelector('[data-parte="cabeza"]')).toBeTruthy();
    const burbuja = container.querySelector('.pausa-paseante-burbuja');
    expect(burbuja.getAttribute('aria-live')).toBe('polite');
    act(() => boton.click());
    expect(FRASES_PAUSA_CURIOSIDAD).toContain(burbuja.textContent);
    fireEvent.keyDown(boton, { key: 'a' });
    expect(burbuja.textContent).toBe(FRASES_PAUSA_CARICIA[0]);
    expect(container.querySelector('.pausa-corazones')).toBeTruthy();
    // La frase se va sola.
    act(() => vi.advanceTimersByTime(6000));
    expect(burbuja.textContent).toBe('');
  });

  it('la presión larga en pantalla táctil es una caricia y no cuenta también como clic', () => {
    vi.useFakeTimers();
    const { container } = render(<PausaPaseante />);
    const boton = screen.getByRole('button', { name: /Pausa, la mascota/ });
    fireEvent.pointerDown(boton, { pointerType: 'touch' });
    act(() => vi.advanceTimersByTime(700));
    fireEvent.pointerUp(boton, { pointerType: 'touch' });
    act(() => boton.click());
    expect(container.querySelector('.pausa-paseante-burbuja').textContent).toBe(FRASES_PAUSA_CARICIA[0]);
  });

  it('con «Menos movimiento» o con el paseo apagado no se desplaza: queda quieto y solo cambia de expresión', () => {
    document.documentElement.setAttribute('data-movimiento', 'reducido');
    const { container, unmount } = render(<PausaPaseante />);
    expect(container.querySelector('.pausa-paseante-capa').hasAttribute('data-quieto')).toBe(true);
    unmount();
    document.documentElement.removeAttribute('data-movimiento');
    sesion.preferencias = { showMascots: true, pausaWalks: false };
    const otra = render(<PausaPaseante />);
    expect(otra.container.querySelector('.pausa-paseante-capa').hasAttribute('data-quieto')).toBe(true);
  });

  it('la capa no recibe clics: solo Pausa (el botón) es interactivo', () => {
    const { container } = render(<PausaPaseante />);
    const capa = container.querySelector('.pausa-paseante-capa');
    expect(capa.querySelectorAll('button')).toHaveLength(1);
    expect(capa.querySelectorAll('a, input, select, textarea')).toHaveLength(0);
  });
});

describe('dónde se monta', () => {
  const pintar = (ruta) => render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<p>Página</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

  it('aparece en el inicio del estudiante y no en una evaluación', async () => {
    pintar('/estudiante/inicio');
    expect(await screen.findByRole('button', { name: /Pausa, la mascota/ })).toBeTruthy();
    cleanup();
    pintar('/estudiante/evaluaciones/3');
    await act(async () => {});
    expect(screen.queryByRole('button', { name: /Pausa, la mascota/ })).toBeNull();
  });

  it('no aparece para docentes, con las mascotas ocultas ni escondido por hoy', async () => {
    sesion.usuario = { role: 'teacher', displayName: 'Profe' };
    pintar('/estudiante/inicio');
    await act(async () => {});
    expect(screen.queryByRole('button', { name: /Pausa, la mascota/ })).toBeNull();
    cleanup();
    sesion.usuario = { role: 'student', displayName: 'Ana' };
    for (const preferencias of [{ showMascots: false }, { showMascots: true, pausaHiddenToday: true }]) {
      sesion.preferencias = preferencias;
      pintar('/estudiante/inicio');
      await act(async () => {});
      expect(screen.queryByRole('button', { name: /Pausa, la mascota/ })).toBeNull();
      cleanup();
    }
  });
});
