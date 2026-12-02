import { Link } from 'react-router-dom';
import { useSesion } from '../context/SesionContext.jsx';

// Aviso único al estudiante sobre los indicadores de dedicación (Parte B). No bloquea la página.
export default function AvisoActividad() {
  const { guardarPreferencias } = useSesion();
  return (
    <section className="aviso-actividad" role="region" aria-labelledby="titulo-aviso-actividad">
      <h2 id="titulo-aviso-actividad">Qué registra MENTOR sobre tu estudio</h2>
      <p>Para darle contexto a tu docente, MENTOR cuenta tu tiempo activo en las clases, tus prácticas, lecciones, entregas y cuántas preguntas haces al tutor. No registra el mouse, las teclas, lo que escribes ni nada fuera de MENTOR, y nada de esto cambia tu nota. Tú ves lo mismo que tu docente.</p>
      <div className="fila-formulario">
        <button type="button" className="boton" onClick={() => guardarPreferencias({ activityNoticeSeen: true })}>Entendido</button>
        <Link to="/estudiante/actividad" className="boton secundario" onClick={() => guardarPreferencias({ activityNoticeSeen: true })}>Ver Mi actividad</Link>
      </div>
    </section>
  );
}
