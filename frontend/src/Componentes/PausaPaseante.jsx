import { useCallback, useEffect, useRef, useState } from 'react';
import { useSesion } from '../context/SesionContext.jsx';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { gsap } from '../utils/gsap.js';
import {
  ALZADO_MANO, HOMBRO_DERECHO, HOMBRO_IZQUIERDO, alAcariciar, alClic, brazoEn, crearEstadoPausa, elegirDestino, estaDormido,
  extremidadEn, pasosDePerezoso, suave,
} from '../utils/pausaPaseante.js';
import Pausa from './Pausa.jsx';
import PausaTierra, { CABEZA_TIERRA, EXTREMIDADES_TIERRA, VISTA_TIERRA } from './PausaTierra.jsx';
import './Recorrido.css';

// Pausa paseante (Parte A): cuelga del borde inferior de la barra superior y avanza mano tras mano,
// muy despacio, por encima del contenido. A veces baja al suelo (el borde inferior de la ventana) y se
// arrastra en cuatro patas, moviendo en cruz una mano y la pata del otro lado, como un perezoso en tierra. Reacciona a clics (curiosidad o molestia) y a caricias.
// La capa no recibe clics: solo Pausa. Se detiene si el puntero se acerca, con la pestaña oculta
// y con «Menos movimiento» (ahí se queda quieto en una esquina y solo cambia de expresión).

const VELOCIDAD = 14; // píxeles por segundo: lento, como un perezoso
const PROBABILIDAD_CAMBIO = 0.35; // al salir a pasear, a veces baja al suelo o vuelve a colgarse
const SUELO_MARGEN = 6;
// Patas que se mueven juntas en tierra: una mano con la pata del lado contrario.
const PARES_TIERRA = { delantera: ['brazo-cerca', 'pierna-lejos'], trasera: ['brazo-lejos', 'pierna-cerca'] };
const BRAZO_IZQUIERDO = '[data-parte="brazo-rama"], [data-parte="agarre"]';
const BRAZO_DERECHO = '[data-parte="brazo-libre"], [data-parte="agarre-derecho"]';
const PARTES_MOVILES = `${BRAZO_IZQUIERDO}, ${BRAZO_DERECHO}, ${Object.keys(EXTREMIDADES_TIERRA).map((nombre) => `[data-parte="${nombre}"]`).join(', ')}, [data-parte="cuerpo-tierra"], [data-parte="cabeza-tierra"], [data-parte="bufanda"]`;
const ESQUIVAR_CADA_MS = 2000; // lo que hay que esquivar se revisa a intervalos, no en cada fotograma
const FRASE_MS = 5000;
const POSE_MS = 4000;
const PRESION_LARGA_MS = 600;
// Zona de la cabeza en las coordenadas del dibujo sin rama (círculo de centro 490,118 y radio 44).
const CABEZA = { x: 490, y: 118, radio: 46 };
const VISTA = { x: 362, y: 36, ancho: 276, alto: 209 };
const VISTAS = { colgado: VISTA, tierra: VISTA_TIERRA };
const CABEZAS = { colgado: CABEZA, tierra: CABEZA_TIERRA };
// Lo que Pausa nunca tapa al detenerse.
const ESQUIVAR = 'input, textarea, select, [contenteditable="true"], .boton:not(.secundario), .chat-formulario, [data-pausa-esquiva]';

const azarEntre = (minimo, maximo) => minimo + Math.random() * (maximo - minimo);

function medidas(modo = 'colgado') {
  const cabecera = document.querySelector('.cabecera')?.getBoundingClientRect();
  const contenido = document.querySelector('.contenido')?.getBoundingClientRect();
  const movil = window.innerWidth < 720;
  const ancho = movil ? 74 : 112;
  const vista = VISTAS[modo];
  const alto = Math.round((ancho * vista.alto) / vista.ancho);
  const borde = cabecera ? Math.max(0, cabecera.bottom) : 0;
  const izquierda = Math.max(8, contenido?.left ?? 8);
  const derecha = Math.min(window.innerWidth, contenido?.right ?? window.innerWidth) - ancho - 8;
  // Franja de la pantalla que ocupa: bajo la barra superior o sobre el borde inferior.
  const franja = modo === 'tierra'
    ? { arriba: window.innerHeight - SUELO_MARGEN - alto, abajo: window.innerHeight - SUELO_MARGEN }
    : { arriba: borde, abajo: borde + alto };
  // En móvil va en una esquina y con poco recorrido.
  return { movil, ancho, alto, borde, franja, unidad: ancho / vista.ancho, minimo: movil ? Math.max(izquierda, derecha - 110) : izquierda, maximo: derecha };
}

export default function PausaPaseante() {
  const { preferencias } = useSesion();
  const pasea = preferencias?.pausaWalks !== false;
  const capa = useRef(null);
  const figura = useRef(null);
  const reglas = useRef(crearEstadoPausa());
  const posicion = useRef(null);
  const viaje = useRef(null);
  const modoRef = useRef('colgado');
  const alCambiarModo = useRef(null);
  const temporizadores = useRef({});
  const pausado = useRef(false);
  const caricia = useRef({ desde: 0, x: 0, y: 0, tiempo: 0, ultimoToque: 0 });
  const presion = useRef({ temporizador: 0, disparada: false });
  const [pose, setPose] = useState('curioso');
  const [frase, setFrase] = useState('');
  const [corazones, setCorazones] = useState(0);
  const [tam, setTam] = useState(() => medidas());
  const [modo, setModo] = useState('colgado');
  const [volteado, setVolteado] = useState(false);

  const quieto = !pasea || prefiereMenosMovimiento();

  const limpiar = useCallback((clave) => clearTimeout(temporizadores.current[clave]), []);
  const programar = useCallback((clave, ms, accion) => {
    clearTimeout(temporizadores.current[clave]);
    temporizadores.current[clave] = setTimeout(accion, ms);
  }, []);

  // Coloca a Pausa sin animar (al iniciar, al cambiar el tamaño de la ventana o en modo quieto).
  const ubicar = useCallback((x) => {
    posicion.current = x;
    if (figura.current) gsap.set(figura.current, { x });
  }, []);

  // Rectángulos que hay que esquivar en la franja donde cuelga Pausa, como tramos horizontales.
  const zonasOcupadas = useCallback((m) => {
    const { franja } = m;
    const elementos = [...document.querySelectorAll(ESQUIVAR)];
    // El foco cuenta si está en un control: al cambiar de página el foco va al contenido principal
    // (tabindex -1), que ocupa todo el ancho y dejaría a Pausa sin lugar adonde ir.
    const activo = document.activeElement;
    if (activo && activo !== document.body && !activo.matches('main, .contenido, [tabindex="-1"]')) elementos.push(activo);
    return elementos
      .filter((elemento) => !figura.current?.contains(elemento))
      .map((elemento) => elemento.getBoundingClientRect())
      .filter((caja) => caja.width && caja.bottom > franja.arriba && caja.top < franja.abajo)
      .map((caja) => [caja.left - 12, caja.right + 12]);
  }, []);

  const mostrarFrase = (texto) => {
    setFrase(texto);
    programar('frase', FRASE_MS, () => setFrase(''));
  };

  // Deja brazos y patas en su lugar (al llegar, al detenerse o al cambiar de dibujo).
  const soltarManos = () => {
    const partes = figura.current?.querySelectorAll(PARTES_MOVILES);
    if (partes?.length) gsap.set(partes, { clearProps: 'transform' });
  };

  // Un instante de un medio paso: el cuerpo avanza y las manos (o patas) se acomodan.
  const aplicarPaso = (paso, p, inicio, avance) => {
    const e = suave(p);
    const alzado = Math.sin(Math.PI * p) * ALZADO_MANO;
    posicion.current = inicio + avance * e;
    gsap.set(figura.current, { x: posicion.current });
    const svg = figura.current?.querySelector('svg');
    if (!svg) return;
    const entre = ([a, b]) => a + (b - a) * e;
    if (modoRef.current === 'tierra') {
      // El dibujo ya mira hacia donde va: «delantera» es hacia adelante.
      for (const par of ['delantera', 'trasera']) {
        const alzar = paso.muevePar === par ? alzado * 0.7 : 0;
        for (const nombre of PARES_TIERRA[par]) {
          const { pivote, largo } = EXTREMIDADES_TIERRA[nombre];
          const pata = svg.querySelector(`[data-parte="${nombre}"]`);
          if (pata) gsap.set(pata, { ...extremidadEn(entre(paso[par]), alzar, largo), svgOrigin: pivote.join(' ') });
        }
      }
      // El cuerpo se mece un poco con cada paso.
      gsap.set(svg.querySelectorAll('[data-parte="cuerpo-tierra"], [data-parte="cabeza-tierra"], [data-parte="bufanda"]'), { y: -Math.sin(Math.PI * p) * 2.5 });
      return;
    }
    const lados = [['izquierda', BRAZO_IZQUIERDO, HOMBRO_IZQUIERDO], ['derecha', BRAZO_DERECHO, HOMBRO_DERECHO]];
    for (const [lado, selector, hombro] of lados) {
      const partes = svg.querySelectorAll(selector);
      if (partes.length) gsap.set(partes, { ...brazoEn(entre(paso[lado]), paso.mueve === lado ? alzado : 0), svgOrigin: hombro });
    }
  };

  // Viaja hasta «destino» mano tras mano (colgado) o pata tras pata (en tierra), y luego descansa.
  const viajar = useCallback((destino, alLlegar) => {
    viaje.current?.kill();
    soltarManos();
    const desde = posicion.current ?? destino;
    const { unidad } = medidas(modoRef.current);
    const pasos = Math.abs(destino - desde) < 4 ? [] : pasosDePerezoso((destino - desde) / unidad);
    if (!pasos.length) {
      alLlegar?.();
      return;
    }
    if (modoRef.current === 'tierra') setVolteado(destino < desde);
    const linea = gsap.timeline({ onComplete: () => { soltarManos(); alLlegar?.(); } });
    let x = desde;
    for (const paso of pasos) {
      const inicio = x;
      const avance = paso.cuerpo * unidad;
      x += avance;
      const avanceDelPaso = { p: 0 };
      linea.to(avanceDelPaso, {
        p: 1, ease: 'none', duration: Math.max(0.5, Math.abs(avance) / VELOCIDAD),
        onUpdate: () => aplicarPaso(paso, avanceDelPaso.p, inicio, avance),
      });
    }
    viaje.current = linea;
    if (pausado.current) linea.pause();
  }, []);

  // Baja al suelo o vuelve a colgarse: se desvanece, cambia de dibujo y aparece en el otro borde.
  const cambiarModo = useCallback((despues) => {
    const nuevo = modoRef.current === 'colgado' ? 'tierra' : 'colgado';
    gsap.to(figura.current, {
      opacity: 0, y: nuevo === 'tierra' ? 24 : -24, duration: 0.6, ease: 'sine.in',
      onComplete: () => {
        modoRef.current = nuevo;
        alCambiarModo.current = despues;
        setModo(nuevo);
        setTam(medidas(nuevo));
      },
    });
  }, []);

  // Tras dibujar el nuevo modo, aparece desde su borde y sigue con lo que tenía pendiente.
  useEffect(() => {
    if (!alCambiarModo.current || !figura.current) return;
    const despues = alCambiarModo.current;
    alCambiarModo.current = null;
    const m = medidas(modo);
    ubicar(Math.min(Math.max(posicion.current ?? m.maximo, m.minimo), m.maximo));
    gsap.fromTo(figura.current, { opacity: 0, y: modo === 'tierra' ? 24 : -24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'sine.out', onComplete: despues });
  }, [modo, ubicar]);

  const descansar = useCallback(() => {
    if (quieto) return;
    // Pausas largas: entre 20 y 40 segundos sin moverse.
    const espera = azarEntre(20000, 40000);
    const ocio = Math.random();
    if (!estaDormido(reglas.current, Date.now())) {
      if (ocio < 0.3) {
        programar('ocio', espera * 0.4, () => {
          setPose('bostezo');
          programar('pose', 2500, () => setPose('curioso'));
        });
      } else if (ocio < 0.55) {
        programar('ocio', espera * 0.3, () => setPose('dormido'));
      }
    }
    programar('paseo', espera, () => {
      if (estaDormido(reglas.current, Date.now())) return descansar();
      setPose('curioso');
      const pasear = () => {
        const m = medidas(modoRef.current);
        viajar(elegirDestino({ desde: posicion.current, minimo: m.minimo, maximo: m.maximo, ancho: m.ancho, zonas: zonasOcupadas(m) }), descansar);
      };
      // En pantallas anchas, a veces baja al suelo o vuelve a la barra antes de pasear.
      if (!medidas().movil && Math.random() < PROBABILIDAD_CAMBIO) cambiarModo(pasear);
      else pasear();
      return undefined;
    });
  }, [quieto, viajar, zonasOcupadas, programar, cambiarModo]);

  // Inicio, cambio de tamaño de ventana y modo quieto.
  useEffect(() => {
    const iniciar = () => {
      // Quieto («Menos movimiento» o paseo apagado), siempre colgado en su esquina.
      if (quieto && modoRef.current !== 'colgado') {
        modoRef.current = 'colgado';
        setModo('colgado');
        gsap.set(figura.current, { opacity: 1, y: 0 });
      }
      const m = medidas(modoRef.current);
      setTam(m);
      const inicial = posicion.current == null ? m.maximo : Math.min(Math.max(posicion.current, m.minimo), m.maximo);
      viaje.current?.kill();
      soltarManos();
      ubicar(quieto ? m.maximo : inicial);
    };
    iniciar();
    if (!quieto) descansar();
    window.addEventListener('resize', iniciar);
    const timers = temporizadores.current;
    return () => {
      window.removeEventListener('resize', iniciar);
      viaje.current?.kill();
      Object.values(timers).forEach(clearTimeout);
    };
  }, [quieto, descansar, ubicar]);

  // Esquivar: si quedó encima del foco, de un campo o del botón principal, se mueve a un lugar libre.
  useEffect(() => {
    if (quieto) return undefined;
    const revisar = () => {
      if (pausado.current || viaje.current?.isActive()) return;
      if (alCambiarModo.current) return;
      const m = medidas(modoRef.current);
      const zonas = zonasOcupadas(m);
      const x = posicion.current ?? m.maximo;
      const tapa = zonas.some(([inicio, fin]) => x + m.ancho > inicio && x < fin);
      if (!tapa) return;
      // Sin un lugar libre se queda donde está: viajar «al mismo punto» reiniciaría su descanso y nunca pasearía.
      const destino = elegirDestino({ desde: x, minimo: m.minimo, maximo: m.maximo, ancho: m.ancho, zonas, distanciaMinima: 0 });
      if (Math.abs(destino - x) >= 4) viajar(destino, descansar);
    };
    const intervalo = setInterval(revisar, ESQUIVAR_CADA_MS);
    return () => clearInterval(intervalo);
  }, [quieto, viajar, descansar, zonasOcupadas]);

  // Si el puntero se acerca mientras avanza, se detiene; con la pestaña oculta, todo se pausa.
  useEffect(() => {
    if (quieto) return undefined;
    let cuadro = 0;
    const cerca = (evento) => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        const caja = figura.current?.getBoundingClientRect();
        if (!caja || !viaje.current) return;
        const distancia = Math.hypot(evento.clientX - (caja.left + caja.width / 2), evento.clientY - (caja.top + caja.height / 2));
        if (distancia < 140 && viaje.current.isActive()) viaje.current.pause();
        else if (distancia >= 140 && !pausado.current && viaje.current.paused() && viaje.current.progress() < 1) viaje.current.resume();
      });
    };
    const visibilidad = () => {
      pausado.current = document.hidden;
      if (document.hidden) viaje.current?.pause(); else viaje.current?.resume();
    };
    window.addEventListener('pointermove', cerca, { passive: true });
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('pointermove', cerca);
      document.removeEventListener('visibilitychange', visibilidad);
    };
  }, [quieto]);

  // Aplica una reacción: expresión, frase y, si toca, corazones o alejarse.
  const reaccionar = (reaccion) => {
    if (!reaccion) return;
    setPose(reaccion.pose);
    mostrarFrase(reaccion.frase);
    if (reaccion.corazones) setCorazones((valor) => valor + 1);
    limpiar('ocio');
    if (reaccion.tipo === 'siesta') {
      viaje.current?.kill();
      soltarManos();
      programar('pose', 60000, () => { setPose('curioso'); descansar(); });
      return;
    }
    programar('pose', reaccion.alejarse ? 10000 : POSE_MS, () => setPose('curioso'));
    if (reaccion.alejarse && !quieto) {
      // Nivel 3: se aleja despacio, sin responder unos segundos.
      const m = medidas(modoRef.current);
      viajar(elegirDestino({ desde: posicion.current, minimo: m.minimo, maximo: m.maximo, ancho: m.ancho, zonas: zonasOcupadas(m), lejos: true }), descansar);
    } else if (!quieto && reaccion.tipo === 'curiosidad' && figura.current) {
      // Se gira para mirar a quien lo tocó: colgado se balancea; en tierra inclina la cabeza.
      const tierra = modoRef.current === 'tierra';
      const parte = figura.current.querySelector(tierra ? '[data-parte="cabeza-tierra"]' : '[data-parte="colgado-toque"]');
      if (parte) gsap.fromTo(parte, { rotation: 0 }, { rotation: 8, svgOrigin: tierra ? '470 170' : '490 58', duration: 0.5, yoyo: true, repeat: 1, ease: 'sine.inOut' });
    }
  };

  function tocar() {
    // Una presión larga ya fue caricia: no cuenta también como clic.
    if (presion.current.disparada) {
      presion.current.disparada = false;
      return;
    }
    if (viaje.current?.isActive()) { viaje.current.kill(); soltarManos(); descansar(); }
    const { estado, reaccion } = alClic(reglas.current, Date.now());
    reglas.current = estado;
    reaccionar(reaccion);
  }

  function acariciar() {
    const { estado, reaccion } = alAcariciar(reglas.current, Date.now());
    reglas.current = estado;
    reaccionar(reaccion);
  }

  // Caricia con el puntero: quedarse (o moverse suave) sobre la cabeza durante medio segundo.
  function moverSobrePausa(evento) {
    // Con el botón presionado o justo después de un clic no es caricia: son clics sobre la cabeza.
    if (evento.pointerType === 'touch' || evento.buttons) return;
    if (performance.now() - caricia.current.ultimoToque < 1200) return;
    const svg = evento.currentTarget.querySelector('svg');
    const caja = svg.getBoundingClientRect();
    const vista = VISTAS[modoRef.current];
    const cabeza = CABEZAS[modoRef.current];
    // En tierra, hacia la izquierda el dibujo va volteado.
    const relativo = (evento.clientX - caja.left) / caja.width;
    const x = vista.x + (modoRef.current === 'tierra' && volteado ? 1 - relativo : relativo) * vista.ancho;
    const y = vista.y + ((evento.clientY - caja.top) / caja.height) * vista.alto;
    const enCabeza = Math.hypot(x - cabeza.x, y - cabeza.y) <= cabeza.radio;
    // Hora en que ocurrió el movimiento (no en que se procesó): en equipos lentos los eventos llegan juntos.
    const ahora = evento.timeStamp || performance.now();
    const previo = caricia.current;
    const velocidad = previo.tiempo ? Math.hypot(evento.clientX - previo.x, evento.clientY - previo.y) / Math.max(1, ahora - previo.tiempo) : 0;
    if (!enCabeza || velocidad > 0.8) {
      caricia.current = { ...previo, desde: 0, x: evento.clientX, y: evento.clientY, tiempo: ahora };
      return;
    }
    const desde = previo.desde || ahora;
    caricia.current = { ...previo, desde, x: evento.clientX, y: evento.clientY, tiempo: ahora };
    if (ahora - desde >= 500) {
      caricia.current.desde = 0;
      acariciar();
    }
  }

  // Presión larga (táctil o mouse): caricia.
  function presionar() {
    caricia.current = { ...caricia.current, desde: 0, ultimoToque: performance.now() };
    clearTimeout(presion.current.temporizador);
    presion.current.disparada = false;
    presion.current.temporizador = setTimeout(() => {
      presion.current.disparada = true;
      acariciar();
    }, PRESION_LARGA_MS);
  }
  const soltar = () => clearTimeout(presion.current.temporizador);

  function teclas(evento) {
    // Con el foco en Pausa, la tecla A (o mantener Enter) es una caricia.
    if (evento.key === 'a' || evento.key === 'A' || (evento.key === 'Enter' && evento.repeat)) {
      evento.preventDefault();
      acariciar();
    }
  }

  // La frase se muestra junto a Pausa, del lado donde hay espacio.
  const haciaIzquierda = (posicion.current ?? tam.maximo) > window.innerWidth / 2;

  return (
    <div className="pausa-paseante-capa" ref={capa} style={modo === 'tierra' ? { bottom: `${SUELO_MARGEN}px` } : { top: `${tam.borde}px` }}
      data-quieto={quieto ? '' : undefined} data-modo={modo}>
      <div className="pausa-paseante" ref={figura} style={{ width: `${tam.ancho}px` }}>
        <button type="button" className="pausa-paseante-boton" aria-label="Pausa, la mascota. Presiona para interactuar"
          aria-describedby="pausa-paseante-ayuda"
          onClick={tocar} onKeyDown={teclas} onPointerMove={moverSobrePausa}
          onPointerDown={presionar} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
          onContextMenu={(evento) => evento.preventDefault()}>
          {modo === 'tierra'
            ? <PausaTierra estado={pose} ancho={tam.ancho} volteado={volteado} />
            : <Pausa estado={pose} rama={false} ancho={tam.ancho} parpadeo={false} />}
        </button>
        <span id="pausa-paseante-ayuda" className="solo-lector">Mantén presionado o pulsa la tecla A para acariciarlo.</span>
        {corazones > 0 && (
          <span key={corazones} className="pausa-corazones" aria-hidden="true">
            {[0, 1, 2].map((indice) => (
              <svg key={indice} viewBox="0 0 24 22" width="16" height="15"><path d="M12 21C5 15 1 11.5 1 7a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 4.5-4 8-11 14z" /></svg>
            ))}
          </span>
        )}
        {/* La burbuja siempre está montada para que cada frase nueva se anuncie. */}
        <p className={`pausa-paseante-burbuja ${haciaIzquierda ? 'izquierda' : 'derecha'} ${frase ? 'visible' : ''}`} aria-live="polite">{frase}</p>
      </div>
    </div>
  );
}
