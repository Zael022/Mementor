import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

// Componente 06: cuando el servidor responde «credenciales incorrectas», los puntos de la contraseña caen como
// partículas ficticias con gravedad, rebote, fricción y choques contra el formulario, se acumulan abajo y se disipan.
// Solo se usa la CANTIDAD de caracteres (nunca los caracteres); la capa es decorativa y no recibe eventos.
const GRAVEDAD = 1800;
const REBOTE = 0.45;
const FRICCION = 0.86;
const RADIO = 4.5;
const MAX_PARTICULAS = 24;
const DURACION_MS = 2600;
const DESVANECER_MS = 600;

function rectRelativo(nodo, base) {
  const rect = nodo.getBoundingClientRect();
  return { x: rect.left - base.left, y: rect.top - base.top, ancho: rect.width, alto: rect.height };
}

// Saca la partícula de un rectángulo por el lado más cercano y refleja su velocidad.
function chocarConRect(p, r) {
  const cx = Math.max(r.x, Math.min(p.x, r.x + r.ancho));
  const cy = Math.max(r.y, Math.min(p.y, r.y + r.alto));
  const dx = p.x - cx;
  const dy = p.y - cy;
  if (dx * dx + dy * dy > RADIO * RADIO) return;
  const izquierda = p.x - r.x + RADIO;
  const derecha = r.x + r.ancho - p.x + RADIO;
  const arriba = p.y - r.y + RADIO;
  const abajo = r.y + r.alto - p.y + RADIO;
  const menor = Math.min(izquierda, derecha, arriba, abajo);
  if (menor === arriba) { p.y = r.y - RADIO; p.vy = -Math.abs(p.vy) * REBOTE; p.vx *= FRICCION; }
  else if (menor === abajo) { p.y = r.y + r.alto + RADIO; p.vy = Math.abs(p.vy) * REBOTE; }
  else if (menor === izquierda) { p.x = r.x - RADIO; p.vx = -Math.abs(p.vx) * REBOTE; }
  else { p.x = r.x + r.ancho + RADIO; p.vx = Math.abs(p.vx) * REBOTE; }
}

const ParticulasContrasena = forwardRef(function ParticulasContrasena({ contenedor }, ref) {
  const lienzo = useRef(null);
  const animacion = useRef(0);

  const detener = () => {
    cancelAnimationFrame(animacion.current);
    animacion.current = 0;
    const ctx = lienzo.current?.getContext?.('2d');
    if (ctx) ctx.clearRect(0, 0, lienzo.current.width, lienzo.current.height);
  };

  useEffect(() => detener, []);

  useImperativeHandle(ref, () => ({
    // campo: el <input> de contraseña; cantidad: número de caracteres que tenía; obstaculos: nodos del formulario.
    lanzar({ campo, cantidad, obstaculos = [] }) {
      const marco = contenedor.current;
      const canvas = lienzo.current;
      const ctx = canvas?.getContext?.('2d');
      if (!marco || !campo || !ctx || !cantidad) return;
      detener();
      const escala = window.devicePixelRatio || 1;
      let base = null;
      // Ajusta el lienzo al formulario; se repite en cada cuadro porque el aviso de error lo alarga y el suelo baja.
      const medir = () => {
        const actual = marco.getBoundingClientRect();
        if (!base || actual.width !== base.width || actual.height !== base.height) {
          canvas.width = Math.round(actual.width * escala);
          canvas.height = Math.round(actual.height * escala);
          canvas.style.width = `${actual.width}px`;
          canvas.style.height = `${actual.height}px`;
          ctx.setTransform(escala, 0, 0, escala, 0, 0);
        }
        base = actual;
      };
      medir();

      const origen = rectRelativo(campo, base);
      // El propio campo no es obstáculo: los puntos nacen dentro de él y, si lo fuera, quedarían apoyados encima.
      const nodos = obstaculos.filter((nodo) => nodo && nodo !== campo && !nodo.contains(campo));
      const color = getComputedStyle(campo).color || '#181b3e';
      const total = Math.min(cantidad, MAX_PARTICULAS);
      // Los puntos nacen donde se veían los caracteres enmascarados.
      const particulas = Array.from({ length: total }, (_, i) => ({
        x: origen.x + 16 + i * 9.5,
        y: origen.y + origen.alto / 2,
        vx: (Math.random() - 0.5) * 220,
        vy: -120 - Math.random() * 220,
      }));
      const inicio = performance.now();
      let anterior = inicio;

      const paso = (ahora) => {
        const dt = Math.min((ahora - anterior) / 1000, 1 / 30);
        anterior = ahora;
        const transcurrido = ahora - inicio;
        medir();
        // Se miden en cada cuadro: el aviso de error aparece después y desplaza el botón.
        const rects = nodos.map((nodo) => rectRelativo(nodo, base));
        for (const p of particulas) {
          p.vy += GRAVEDAD * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          for (const r of rects) chocarConRect(p, r);
          // Paredes y suelo del formulario.
          if (p.x < RADIO) { p.x = RADIO; p.vx = Math.abs(p.vx) * REBOTE; }
          if (p.x > base.width - RADIO) { p.x = base.width - RADIO; p.vx = -Math.abs(p.vx) * REBOTE; }
          if (p.y > base.height - RADIO) { p.y = base.height - RADIO; p.vy = -Math.abs(p.vy) * REBOTE; p.vx *= FRICCION; }
        }
        // Choques simples entre partículas para que se apilen en lugar de atravesarse.
        for (let i = 0; i < particulas.length; i += 1) {
          for (let j = i + 1; j < particulas.length; j += 1) {
            const a = particulas[i];
            const b = particulas[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distancia = Math.hypot(dx, dy) || 0.01;
            if (distancia < RADIO * 2) {
              const empuje = (RADIO * 2 - distancia) / 2;
              const nx = dx / distancia;
              const ny = dy / distancia;
              a.x -= nx * empuje; a.y -= ny * empuje;
              b.x += nx * empuje; b.y += ny * empuje;
              const relativa = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
              if (relativa < 0) {
                const impulso = -relativa * (1 + REBOTE) / 2;
                a.vx -= impulso * nx; a.vy -= impulso * ny;
                b.vx += impulso * nx; b.vy += impulso * ny;
              }
            }
          }
        }
        ctx.clearRect(0, 0, base.width, base.height);
        ctx.globalAlpha = transcurrido < DURACION_MS ? 1 : Math.max(0, 1 - (transcurrido - DURACION_MS) / DESVANECER_MS);
        ctx.fillStyle = color;
        for (const p of particulas) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, RADIO, 0, Math.PI * 2);
          ctx.fill();
        }
        if (transcurrido < DURACION_MS + DESVANECER_MS) animacion.current = requestAnimationFrame(paso);
        else detener();
      };
      animacion.current = requestAnimationFrame(paso);
    },
    detener,
  }), [contenedor]);

  return <canvas ref={lienzo} className="particulas-contrasena" aria-hidden="true" data-testid="particulas" />;
});

export default ParticulasContrasena;
