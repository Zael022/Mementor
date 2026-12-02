import { useId, useState } from 'react';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { CATEGORIAS_RETRO, aSegundos, aMinuto } from '../utils/comunidad.js';
import Campo from './Campo.jsx';
import { Aviso, MensajeError } from './Estados.jsx';

// «Dar retroalimentación» de una clase en vivo o una lección con video (Parte C).
// Es anónima ante el docente; se puede editar o borrar durante 48 horas.
function Formulario({ inicial, grabada, alGuardar, alCancelar, enviando }) {
  const [valoracion, setValoracion] = useState(inicial?.rating ?? null);
  const [categorias, setCategorias] = useState(inicial?.categories ?? []);
  const [minuto, setMinuto] = useState(inicial?.videoSecond != null ? aMinuto(inicial.videoSecond) : '');
  const [parte, setParte] = useState(inicial?.partText ?? '');
  const [comentario, setComentario] = useState(inicial?.comment ?? '');
  const [errorMinuto, setErrorMinuto] = useState('');
  const grupo = useId();

  const alternar = (clave) => setCategorias((actual) => (actual.includes(clave) ? actual.filter((item) => item !== clave) : [...actual, clave]));

  function enviar(evento) {
    evento.preventDefault();
    const segundos = grabada && minuto.trim() ? aSegundos(minuto) : null;
    if (grabada && minuto.trim() && segundos == null) {
      setErrorMinuto('Escribe el minuto como 12:30.');
      return;
    }
    setErrorMinuto('');
    alGuardar({ rating: valoracion, categories: categorias, videoSecond: segundos, partText: grabada ? undefined : parte, comment: comentario });
  }

  return (
    <form className="formulario retro-formulario" onSubmit={enviar}>
      <fieldset>
        <legend>¿Cómo valorarías la clase? <span className="tenue">(opcional)</span></legend>
        <div className="retro-estrellas" role="radiogroup" aria-label="Valoración de 1 a 5">
          {[1, 2, 3, 4, 5].map((numero) => (
            <label key={numero} className={valoracion === numero ? 'activa' : ''}>
              <input type="radio" name={`${grupo}-valoracion`} value={numero} checked={valoracion === numero} onChange={() => setValoracion(numero)} />
              {numero}
            </label>
          ))}
          {valoracion && <button type="button" className="boton-texto" onClick={() => setValoracion(null)}>Quitar</button>}
        </div>
      </fieldset>
      <fieldset>
        <legend>¿Qué pasó?</legend>
        <div className="retro-categorias">
          {CATEGORIAS_RETRO.map(([clave, texto]) => (
            <label key={clave} className="casilla">
              <input type="checkbox" checked={categorias.includes(clave)} onChange={() => alternar(clave)} /> {texto}
            </label>
          ))}
        </div>
      </fieldset>
      {grabada
        ? <Campo etiqueta="Minuto del video (opcional)" valor={minuto} alCambiar={setMinuto} placeholder="12:30" inputMode="numeric" ayuda="Por ejemplo, «No entendí en el 12:30»." error={errorMinuto} />
        : <Campo etiqueta="Tema o parte de la clase (opcional)" valor={parte} alCambiar={setParte} maxLength={200} />}
      <Campo etiqueta="Comentario (opcional)" tipo="textarea" filas={3} valor={comentario} alCambiar={setComentario} maxLength={1000} ayuda={`${comentario.length}/1000 · Tu docente lo lee sin tu nombre.`} />
      <div className="acciones">
        <button type="submit" className="boton" disabled={enviando || (!categorias.length && !valoracion)}>Enviar</button>
        <button type="button" className="boton secundario" onClick={alCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

export default function Retroalimentacion({ cursoId, sessionId, lessonId }) {
  const consulta = sessionId ? `sessionId=${sessionId}` : `lessonId=${lessonId}`;
  const estado = useDatos(cursoId ? `/courses/${cursoId}/feedback/mine?${consulta}` : null);
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [apoyo, setApoyo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if (!estado.datos) return null;
  const { feedback: propia, canGive: puede, recorded: grabada } = estado.datos;
  if (!propia && !puede) return null;

  async function guardar(valores) {
    const respuesta = await ejecutar(() => (propia
      ? api.put(`/feedback/${propia.id}`, valores)
      : api.post(`/courses/${cursoId}/feedback`, { ...(sessionId ? { sessionId } : { lessonId }), ...valores })));
    if (!respuesta) return;
    setAbierto(false);
    setMensaje(propia ? 'Retroalimentación actualizada.' : '¡Gracias! Tu docente la verá sin tu nombre.');
    setApoyo(respuesta.data.support || '');
    estado.recargar();
  }

  async function borrar() {
    if (await ejecutar(() => api.delete(`/feedback/${propia.id}`))) {
      setMensaje('Retroalimentación borrada.');
      estado.recargar();
    }
  }

  return (
    <section className="retroalimentacion" aria-label="Retroalimentación de la clase">
      {!abierto && (
        <div className="acciones">
          {!propia && <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>Dar retroalimentación</button>}
          {propia?.canEdit && <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>Editar mi retroalimentación</button>}
          {propia?.canEdit && <button type="button" className="boton-texto" disabled={enviando} onClick={borrar}>Borrar</button>}
          {propia && <span className="tenue pequeno">Ya diste tu retroalimentación{propia.canEdit ? ' (puedes cambiarla durante 48 horas)' : ''}.</span>}
        </div>
      )}
      {abierto && <Formulario inicial={propia} grabada={grabada} enviando={enviando} alGuardar={guardar} alCancelar={() => setAbierto(false)} />}
      <MensajeError error={error} />
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      {apoyo && <p className="aviso info" role="status">{apoyo}</p>}
    </section>
  );
}
