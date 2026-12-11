import { m } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import IconoAsistente from './IconoAsistente.jsx';
import { ASISTENTES_CON_PAGINA, estiloDe, rutaAsistente } from '../utils/asistentesVisual.js';

const MotionSpan = m.span;
const RESORTE = { type: 'spring', stiffness: 380, damping: 32 };

// Fila de herramientas de IA solo para teléfono (el CSS la oculta en tableta y escritorio).
// A la derecha, el título cambia con la herramienta activa o la que se señala.
export default function HerramientasTelefono({ catalogo, activa = null }) {
  const [senalada, setSenalada] = useState(null);
  const herramientas = (catalogo || []).filter((item) => ASISTENTES_CON_PAGINA.includes(item.key));
  if (herramientas.length === 0) return null;

  const visible = herramientas.find((item) => item.key === (senalada ?? activa));
  const titulo = visible?.name ?? 'Elige uno';

  return (
    <div className="herramientas-telefono">
      <nav aria-label="Herramientas de IA" className="herramientas-fila" onMouseLeave={() => setSenalada(null)}>
        {herramientas.map((item) => {
          const estilo = estiloDe(item.key);
          const esActiva = item.key === activa;
          return (
            <Link key={item.key} to={rutaAsistente(item.key)} aria-label={item.name} title={item.name}
              aria-current={esActiva ? 'page' : undefined}
              className={`herramienta-boton acento-${estilo.color}${esActiva ? ' activa' : ''}`}
              onFocus={() => setSenalada(item.key)} onBlur={() => setSenalada(null)}
              onPointerEnter={() => setSenalada(item.key)}>
              {esActiva && <MotionSpan layoutId="herramienta-activa" className="herramienta-indicador" transition={RESORTE} aria-hidden="true" />}
              <span className="herramienta-icono"><IconoAsistente nombre={estilo.icono} tamano={20} /></span>
            </Link>
          );
        })}
      </nav>
      <p className="herramientas-titulo" aria-hidden="true">
        <MotionSpan key={titulo} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>{titulo}</MotionSpan>
      </p>
    </div>
  );
}
