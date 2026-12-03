import { Link } from 'react-router-dom';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Parte J5a: invitación al diagnóstico inicial cuando el docente lo activó. Siempre se puede saltar.
export default function AvisoDiagnostico({ cursoId, base }) {
  const diagnostico = useDatos(`/courses/${cursoId}/diagnostic`);
  const { enviando, ejecutar } = useEnvio();
  const datos = diagnostico.datos;
  if (!datos?.enabled) return null;
  const ruta = `${base}/cursos/${cursoId}/diagnostico`;
  if (datos.mine && !datos.mine.skipped) {
    return <p className="pequeno"><Link className="enlace-tactil" to={ruta}>Ver mi plan sugerido del diagnóstico</Link></p>;
  }
  if (datos.mine?.skipped) return <p className="pequeno"><Link className="enlace-tactil" to={ruta}>Hacer el diagnóstico inicial</Link></p>;
  return (
    <section className="tarjeta aviso-diagnostico" aria-labelledby={`diagnostico-${cursoId}`}>
      <h2 id={`diagnostico-${cursoId}`}>Diagnóstico inicial (5 a 10 minutos)</h2>
      <p>{datos.intro || 'Unas preguntas sobre lo que ya sabes y cómo prefieres estudiar, para sugerirte por dónde empezar.'} No afecta tu nota.</p>
      <div className="acciones">
        <Link className="boton" to={ruta}>Empezar</Link>
        <button type="button" className="boton secundario" disabled={enviando}
          onClick={async () => { if (await ejecutar(() => api.post(`/courses/${cursoId}/diagnostic/skip`))) diagnostico.recargar(); }}>Ahora no</button>
      </div>
    </section>
  );
}
