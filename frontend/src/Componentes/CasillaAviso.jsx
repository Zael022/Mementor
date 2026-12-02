import { useId } from 'react';

// Casilla «Avisar a los estudiantes» (Parte F): decide si el cambio genera un correo.
export default function CasillaAviso({ activo, alCambiar, texto = 'Avisar a los estudiantes de este cambio', ayuda }) {
  const id = useId();
  return (
    <div className="casilla-aviso">
      <label className="casilla" htmlFor={id}>
        <input id={id} type="checkbox" checked={activo} onChange={(evento) => alCambiar(evento.target.checked)} aria-describedby={ayuda ? `${id}-ayuda` : undefined} />
        {texto}
      </label>
      {ayuda && <small id={`${id}-ayuda`} className="tenue">{ayuda}</small>}
    </div>
  );
}
