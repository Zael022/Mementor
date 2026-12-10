import { useState } from 'react';
import BarraProgreso from './BarraProgreso.jsx';
import Campo from './Campo.jsx';
import Desplegable from './Desplegable.jsx';
import { MensajeError } from './Estados.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { anunciar } from './Anunciador.jsx';

// Fase 5b (39): examen completo propuesto por la IA con el material del curso. Queda en borrador para revisarlo.
export default function GenerarExamen({ cursoId, temas, alCrear }) {
  const [datos, setDatos] = useState({ topicId: '', focus: '', count: 10, title: '', passingScore: 60 });
  const [aviso, setAviso] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function generar(evento) {
    evento.preventDefault();
    setAviso(null);
    const respuesta = await ejecutar(() => api.post(`/courses/${cursoId}/assessments/generate`, {
      topicId: Number(datos.topicId), focus: datos.focus.trim(), count: Number(datos.count), passingScore: Number(datos.passingScore),
      ...(datos.title.trim() ? { title: datos.title.trim() } : {}),
    }));
    if (!respuesta) return;
    if (!respuesta.data.assessment) { setAviso(respuesta.data.message); return; }
    anunciar(`Examen en borrador con ${respuesta.data.assessment.questionCount} preguntas. Revísalo antes de publicarlo.`);
    setDatos((previo) => ({ ...previo, focus: '', title: '' }));
    alCrear(respuesta.data.assessment.id);
  }

  return (
    <Desplegable etiqueta="Generar examen con IA">
      <section className="tarjeta">
        <p className="tenue">La IA arma preguntas de opción múltiple solo con el material del curso (Fuentes del tutor y lecciones publicadas), cada una con su fuente. El examen queda en borrador: lo revisas, corriges y publicas tú.</p>
        <form onSubmit={generar}>
          <div className="fila-formulario">
            <Campo etiqueta="Tema del examen" tipo="select" valor={datos.topicId} alCambiar={cambiar('topicId')} required
              opciones={[{ valor: '', texto: 'Selecciona un tema' }, ...temas.map((tema) => ({ valor: tema.id, texto: tema.title }))]} />
            <Campo etiqueta="Enfoque" valor={datos.focus} alCambiar={cambiar('focus')} required minLength={3} maxLength={200} ayuda="Por ejemplo: fracciones equivalentes y comparación." />
          </div>
          <div className="fila-formulario">
            <Campo etiqueta="Cantidad de preguntas" tipo="number" min={5} max={20} valor={datos.count} alCambiar={cambiar('count')} required />
            <Campo etiqueta="Nota mínima (%)" tipo="number" min={0} max={100} valor={datos.passingScore} alCambiar={cambiar('passingScore')} required />
            <Campo etiqueta="Título (opcional)" valor={datos.title} alCambiar={cambiar('title')} maxLength={180} />
          </div>
          {enviando && <BarraProgreso valor={null} etiqueta="Preparando el examen" estado="La IA está leyendo el material del curso y el servidor revisa cada pregunta…" />}
          {aviso && <p className="aviso" role="status">{aviso}</p>}
          <MensajeError error={error} />
          <button type="submit" className="boton" disabled={enviando || !datos.topicId || datos.focus.trim().length < 3} aria-busy={enviando}>
            {enviando ? 'Preparando…' : 'Generar examen en borrador'}
          </button>
        </form>
      </section>
    </Desplegable>
  );
}
