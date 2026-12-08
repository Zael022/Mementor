import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSesion } from '../context/SesionContext.jsx';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { gsap } from '../utils/gsap.js';
import { crearPausaAnimada } from '../utils/pausaAnimada.js';
import { ESQUELETOS } from '../utils/pausaMarcha.js';
import { alAcariciar, alClic, crearEstadoPausa, elegirDestino, estaDormido } from '../utils/pausaPaseante.js';
import './Recorrido.css';

// Pausa paseante (Parte A): un perezoso en estilo plano que cuelga del borde inferior de la barra superior y
// avanza mano tras mano, muy despacio, por encima del contenido. A veces baja al suelo (el borde inferior de la
// ventana) y se arrastra con las garras. El dibujo y el movimiento viven en utils/pausaAnimada.js; aquí se
// decide adónde va, cuándo descansa y cómo reacciona a clics (curiosidad o molestia) y a caricias.
// La capa no recibe clics: solo Pausa. Se detiene si el puntero se acerca, con la pestaña oculta
// y con «Menos movimiento» (ahí se queda quieto en una esquina y solo cambia de expresión).

const PROBABILIDAD_CAMBIO = 0.35; // al salir a pasear, a veces baja al suelo o vuelve a colgarse
const SUELO_MARGEN = 6;
const ESQUIVAR_CADA_MS = 2000; // lo que hay que esquivar se revisa a intervalos, no en cada fotograma
const FRASE_MS = 5000;
const POSE_MS = 4000;
const PRESION_LARGA_MS = 600;
const TAPADO_MS = 1800; // en la molestia fuerte se tapa la cara un momento antes de alejarse
const CERCA_PX = 140; // con el puntero más cerca que esto, deja de avanzar
// Lo que Pausa nunca tapa al detenerse.
const ESQUIVAR = 'input, textarea, select, [contenteditable="true"], .boton:not(.secundario), .chat-formulario, [data-pausa-esquiva]';

const azarEntre = (minimo, maximo) => minimo + Math.random() * (maximo - minimo);
const entre = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), maximo);

function medidas(modo = 'colgado') {
  const cabecera = document.querySelector('.cabecera')?.getBoundingClientRect();
  const contenido = document.querySelector('.contenido')?.getBoundingClientRect();
  const movil = window.innerWidth < 720;
  // Píxeles por unidad del dibujo: más pequeño en pantallas angostas.
  const escala = movil ? 0.52 : 0.78;
  const vista = ESQUELETOS[modo].vista;
  const ancho = vista.ancho * escala;
  const alto = vista.alto * escala;
  const borde = cabecera ? Math.max(0, cabecera.bottom) : 0;
  const izquierda = Math.max(8, contenido?.left ?? 8);
  const derecha = Math.min(window.innerWidth, contenido?.right ?? window.innerWidth) - ancho - 8;
  // Franja de la pantalla que ocupa: bajo la barra superior (las garras quedan encima del borde) o sobre el borde inferior.
  const franja = modo === 'tierra'
    ? { arriba: window.innerHeight - SUELO_MARGEN - alto, abajo: window.innerHeight - SUELO_MARGEN }
    : { arriba: borde, abajo: borde + alto + vista.y * escala };
  // En móvil va en una esquina y con poco recorrido.
  return { movil, escala, ancho, alto, borde, franja, minimo: movil ? Math.max(izquierda, derecha - 110) : izquierda, maximo: derecha };
}

export default function PausaPaseante() {
  const { preferencias } = useSesion();
  const pasea = preferencias?.pausaWalks !== false;
  const figura = useRef(null);
  const dibujo = useRef(null);
  const pausa = useRef(null); // Pausa animado (utils/pausaAnimada.js)
  const reglas = useRef(crearEstadoPausa());
  const posicion = useRef(null);
  const modoRef = useRef('colgado');
  const poseRef = useRef('curioso');
  const alCambiarModo = useRef(null);
  const temporizadores = useRef({});
  const oculto = useRef(false);
  const punteroCerca = useRef(false);
  const caricia = useRef({ desde: 0, x: 0, y: 0, tiempo: 0, ultimoToque: -Infinity });
  const presion = useRef({ temporizador: 0, disparada: false });
  const [pose, setPose] = useState('curioso');
  const [frase, setFrase] = useState('');
  const [corazones, setCorazones] = useState(null);
  const [tam, setTam] = useState(() => medidas());
  const [modo, setModo] = useState('colgado');

  const quieto = !pasea || prefiereMenosMovimiento();

  // En móvil, una mascota decorativa se oculta mientras su dibujo o frase tapa contenido.
  useEffect(() => {
    const capa = figura.current?.parentElement;
    if (!capa) return undefined;
    const colisiona = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const revisar = () => {
      if (window.innerWidth > 800) {
        capa.removeAttribute('data-sin-espacio');
        capa.removeAttribute('aria-hidden');
        capa.inert = false;
        return;
      }
      const cajas = [figura.current?.getBoundingClientRect()];
      const burbuja = capa.querySelector('.pausa-paseante-burbuja.visible');
      if (burbuja) cajas.push(burbuja.getBoundingClientRect());
      const elementos = document.querySelectorAll('h1, h2, h3, p, label, a, button, input, select, textarea, [contenteditable="true"], main span:not(.solo-lector):not([aria-hidden="true"])');
      const tapa = [...elementos].some((elemento) => {
        if (capa.contains(elemento) || !elemento.getClientRects().length) return false;
        if (elemento.tagName === 'SPAN' && !elemento.textContent.trim()) return false;
        const caja = elemento.getBoundingClientRect();
        if (caja.bottom <= 0 || caja.top >= window.innerHeight) return false;
        return cajas.some((propia) => propia && propia.width > 0 && propia.height > 0 && colisiona(propia, caja));
      });
      if (tapa) {
        capa.setAttribute('data-sin-espacio', '');
        capa.setAttribute('aria-hidden', 'true');
        capa.inert = true;
      } else {
        capa.removeAttribute('data-sin-espacio');
        capa.removeAttribute('aria-hidden');
        capa.inert = false;
      }
    };
    revisar();
    const intervalo = setInterval(revisar, 200);
    window.addEventListener('scroll', revisar, true);
    window.addEventListener('resize', revisar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('scroll', revisar, true);
      window.removeEventListener('resize', revisar);
    };
  }, [modo, frase]);

  const limpiar = useCallback((clave) => clearTimeout(temporizadores.current[clave]), []);
  const programar = useCallback((clave, ms, accion) => {
    clearTimeout(temporizadores.current[clave]);
    temporizadores.current[clave] = setTimeout(accion, ms);
  }, []);

  // Crea a Pausa dentro del svg y le pasa el tiempo en cada cuadro. Él mismo mueve el contenedor
  // (alMover) a la vez que sus brazos, así las manos agarradas no se deslizan.
  useLayoutEffect(() => {
    if (quieto && modoRef.current !== 'colgado') {
      // Quieto («Menos movimiento» o paseo apagado): siempre colgado en su esquina.
      modoRef.current = 'colgado';
      setModo('colgado');
      gsap.set(figura.current, { opacity: 1, y: 0 });
    }
    const m = medidas(modoRef.current);
    const inicial = quieto || posicion.current == null ? m.maximo : entre(posicion.current, m.minimo, m.maximo);
    const ubicar = (x) => {
      posicion.current = x;
      if (figura.current) gsap.set(figura.current, { x });
    };
    const animado = crearPausaAnimada(dibujo.current, { modo: modoRef.current, escala: m.escala, x: inicial, quieto, alMover: ubicar });
    animado.setPose(poseRef.current);
    ubicar(animado.x);
    pausa.current = animado;
    setTam(m);
    if (quieto) {
      return () => {
        animado.destruir();
        pausa.current = null;
      };
    }
    const cuadro = (tiempo, delta) => animado.actualizar(delta / 1000);
    gsap.ticker.add(cuadro);
    return () => {
      gsap.ticker.remove(cuadro);
      animado.destruir();
      pausa.current = null;
    };
  }, [quieto]);

  // Cada expresión nueva se la pasa al dibujo.
  useEffect(() => {
    poseRef.current = pose;
    pausa.current?.setPose(pose);
  }, [pose]);

  // Rectángulos que hay que esquivar en la franja donde está Pausa, como tramos horizontales.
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

  useEffect(() => {
    if (!frase) return undefined;
    const cerrarFuera = (evento) => {
      if (!figura.current?.contains(evento.target)) setFrase('');
    };
    document.addEventListener('pointerdown', cerrarFuera);
    return () => document.removeEventListener('pointerdown', cerrarFuera);
  }, [frase]);

  // Los corazones salen de la cabeza, esté donde esté dentro del dibujo.
  const mostrarCorazones = () => {
    const cabeza = pausa.current?.cabezaEnPantalla();
    const caja = figura.current?.getBoundingClientRect();
    const medida = cabeza && caja && caja.width;
    setCorazones((previo) => ({
      clave: (previo?.clave ?? 0) + 1,
      x: medida ? cabeza.x - caja.left : tam.ancho / 2,
      y: medida ? Math.max(0, cabeza.y - caja.top - cabeza.radio) : 0,
    }));
  };

  // Viaja hasta «destino» (izquierda del dibujo, en píxeles) y luego hace lo que siga.
  const viajar = useCallback((destino, alLlegar) => {
    const animado = pausa.current;
    if (!animado) return;
    if (Math.abs(destino - (posicion.current ?? destino)) < 4) {
      alLlegar?.();
      return;
    }
    animado.caminar(destino, alLlegar);
  }, []);

  // Baja al suelo o vuelve a colgarse: se desvanece, cambia de dibujo y aparece en el otro borde.
  const cambiarModo = useCallback((despues) => {
    const nuevo = modoRef.current === 'colgado' ? 'tierra' : 'colgado';
    gsap.to(figura.current, {
      opacity: 0, y: nuevo === 'tierra' ? 24 : -24, duration: 0.6, ease: 'sine.in',
      onComplete: () => {
        modoRef.current = nuevo;
        const m = medidas(nuevo);
        pausa.current?.reiniciar({ modo: nuevo, escala: m.escala, x: entre(posicion.current ?? m.maximo, m.minimo, m.maximo) });
        alCambiarModo.current = despues;
        setModo(nuevo);
        setTam(m);
      },
    });
  }, []);

  // Tras dibujar el nuevo modo, aparece desde su borde y sigue con lo que tenía pendiente.
  useEffect(() => {
    if (!alCambiarModo.current || !figura.current) return;
    const despues = alCambiarModo.current;
    alCambiarModo.current = null;
    gsap.fromTo(figura.current, { opacity: 0, y: modo === 'tierra' ? 24 : -24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'sine.out', onComplete: despues });
  }, [modo]);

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

  // Inicio y cambio de tamaño de la ventana.
  useEffect(() => {
    const iniciar = () => {
      const m = medidas(modoRef.current);
      setTam(m);
      const animado = pausa.current;
      if (!animado) return;
      const x = quieto ? m.maximo : entre(posicion.current ?? m.maximo, m.minimo, m.maximo);
      // Si nada cambió (misma escala y sigue dentro del recorrido) no lo interrumpe.
      if (animado.escala === m.escala && Math.abs(x - (posicion.current ?? x)) < 1) return;
      const andaba = animado.caminando;
      animado.reiniciar({ escala: m.escala, x });
      // Si iba de paseo, vuelve a descansar para que el siguiente paseo no se pierda.
      if (andaba && !quieto) descansar();
    };
    if (!quieto) descansar();
    window.addEventListener('resize', iniciar);
    const timers = temporizadores.current;
    return () => {
      window.removeEventListener('resize', iniciar);
      Object.values(timers).forEach(clearTimeout);
    };
  }, [quieto, descansar]);

  // Esquivar: si quedó encima del foco, de un campo o del botón principal, se mueve a un lugar libre.
  useEffect(() => {
    if (quieto) return undefined;
    const revisar = () => {
      const animado = pausa.current;
      if (!animado || oculto.current || punteroCerca.current || animado.caminando || alCambiarModo.current) return;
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

  // Si el puntero se acerca, termina el paso que estaba dando y espera; con la pestaña oculta, todo se pausa.
  // Mientras tanto lo sigue con la mirada.
  useEffect(() => {
    if (quieto) return undefined;
    let cuadro = 0;
    const actualizarPausa = () => pausa.current?.pausar(oculto.current || punteroCerca.current);
    const cerca = (evento) => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        const caja = figura.current?.getBoundingClientRect();
        if (!caja) return;
        pausa.current?.mirar(evento.clientX, evento.clientY);
        const distancia = Math.hypot(evento.clientX - (caja.left + caja.width / 2), evento.clientY - (caja.top + caja.height / 2));
        punteroCerca.current = distancia < CERCA_PX;
        actualizarPausa();
      });
    };
    const fuera = () => {
      pausa.current?.mirar(null);
      punteroCerca.current = false;
      actualizarPausa();
    };
    const visibilidad = () => {
      oculto.current = document.hidden;
      actualizarPausa();
    };
    window.addEventListener('pointermove', cerca, { passive: true });
    document.documentElement.addEventListener('pointerleave', fuera);
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('pointermove', cerca);
      document.documentElement.removeEventListener('pointerleave', fuera);
      document.removeEventListener('visibilitychange', visibilidad);
    };
  }, [quieto]);

  // Aplica una reacción: expresión, frase y, si toca, corazones, un gesto o alejarse.
  const reaccionar = (reaccion) => {
    if (!reaccion) return;
    setPose(reaccion.pose);
    mostrarFrase(reaccion.frase);
    if (reaccion.corazones) mostrarCorazones();
    limpiar('ocio');
    limpiar('destapar');
    if (reaccion.tipo === 'siesta') {
      pausa.current?.detener();
      programar('pose', 60000, () => { setPose('curioso'); descansar(); });
      return;
    }
    programar('pose', reaccion.alejarse ? 10000 : POSE_MS, () => setPose('curioso'));
    if (quieto) return;
    if (reaccion.alejarse) {
      // Nivel 3: se tapa la cara un momento y luego se aleja despacio, sin responder unos segundos.
      // El dibujo no suelta la barra para caminar mientras tiene la mano en la cara.
      programar('destapar', TAPADO_MS, () => setPose('molesto'));
      const m = medidas(modoRef.current);
      viajar(elegirDestino({ desde: posicion.current, minimo: m.minimo, maximo: m.maximo, ancho: m.ancho, zonas: zonasOcupadas(m), lejos: true }), descansar);
    } else {
      // Gesto breve: inclina la cabeza (curiosidad), se menea (caricia) o la sacude (molestia).
      pausa.current?.reaccionar(reaccion.tipo);
    }
  };

  function tocar() {
    // Una presión larga ya fue caricia: no cuenta también como clic.
    if (presion.current.disparada) {
      presion.current.disparada = false;
      return;
    }
    if (pausa.current?.caminando) {
      pausa.current.detener();
      descansar();
    }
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
    const cabeza = pausa.current?.cabezaEnPantalla();
    const enCabeza = Boolean(cabeza?.radio) && Math.hypot(evento.clientX - cabeza.x, evento.clientY - cabeza.y) <= cabeza.radio * 1.05;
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
  // Colgado, el dibujo empieza un poco arriba del borde: ahí van las garras agarradas.
  const subida = modo === 'tierra' ? 0 : ESQUELETOS.colgado.vista.y * tam.escala;

  return (
    <div className="pausa-paseante-capa" style={modo === 'tierra' ? { bottom: `${SUELO_MARGEN}px` } : { top: `${tam.borde}px` }}
      data-quieto={quieto ? '' : undefined} data-modo={modo}>
      <div className="pausa-paseante" ref={figura} style={{ width: `${tam.ancho}px` }}>
        <button type="button" className="pausa-paseante-boton" aria-label="Pausa, la mascota. Presiona para interactuar"
          aria-describedby="pausa-paseante-ayuda" style={{ marginTop: `${subida}px` }}
          onClick={tocar} onKeyDown={teclas} onPointerMove={moverSobrePausa}
          onPointerDown={presionar} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
          onContextMenu={(evento) => evento.preventDefault()}>
          {/* El contenido del svg lo dibuja utils/pausaAnimada.js; React solo pone la caja y la clase. */}
          <svg ref={dibujo} className={`pausa pausa-animada${modo === 'tierra' ? ' pausa-tierra' : ''}`} width={tam.ancho} height={tam.alto}
            aria-hidden="true" focusable="false" overflow="visible" data-estado={pose} />
        </button>
        <span id="pausa-paseante-ayuda" className="solo-lector">Mantén presionado o pulsa la tecla A para acariciarlo.</span>
        {corazones && (
          <span key={corazones.clave} className="pausa-corazones" aria-hidden="true" style={{ left: `${corazones.x}px`, top: `${corazones.y}px` }}>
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
