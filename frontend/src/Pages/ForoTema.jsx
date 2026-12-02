import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import Reportar from '../Componentes/Reportar.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import EstadoForo from '../Componentes/EstadoForo.jsx';

// Un mensaje del tema: editar y borrar lo propio, reaccionar, reportar y (si modera) ocultar mientras se revisa.
function Mensaje({ post, alCambiar }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(post.body ?? '');
  const { enviando, error, ejecutar } = useEnvio();

  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.put(`/forums/posts/${post.id}`, { body: texto }))) {
      setEditando(false);
      alCambiar();
    }
  }

  if (post.deleted) return <li className="mensaje-foro tenue"><em>Mensaje borrado por su autor.</em></li>;
  if (post.hidden) return <li className="mensaje-foro tenue"><em>Mensaje oculto mientras se revisa.</em></li>;
  return (
    <li className="mensaje-foro">
      <p className="pequeno"><strong>{post.author}</strong> <span className="tenue">· {fechaHora(post.createdAt)}{post.edited ? ' · editado' : ''}</span></p>
      {editando ? (
        <form onSubmit={guardar}>
          <Campo etiqueta="Editar mensaje" tipo="textarea" filas={3} valor={texto} alCambiar={setTexto} required minLength={2} maxLength={4000} />
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando}>Guardar</button>
            <button type="button" className="boton secundario" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </form>
      ) : <p className="cuerpo-mensaje">{post.body}</p>}
      <div className="acciones">
        <button type="button" className={`boton-texto ${post.reactedByMe ? 'activo' : ''}`} aria-pressed={post.reactedByMe} disabled={enviando}
          onClick={() => ejecutar(() => api.post(`/forums/posts/${post.id}/reaction`)).then(alCambiar)}>
          👍 <span className="solo-lector">Me sirve</span> {post.reactions}
        </button>
        {post.mine && !editando && <button type="button" className="boton-texto" onClick={() => setEditando(true)}>Editar</button>}
        {post.mine && <button type="button" className="boton-texto" disabled={enviando} onClick={() => ejecutar(() => api.delete(`/forums/posts/${post.id}`)).then(alCambiar)}>Borrar</button>}
        {!post.mine && <Reportar ruta={`/forums/posts/${post.id}/report`} />}
        {post.canModerate && <Reportar ruta={`/forums/posts/${post.id}/hide`} etiqueta="Ocultar (moderación)" confirmar="Ocultar y enviar a revisión" alTerminar={alCambiar} />}
      </div>
      <MensajeError error={error} />
    </li>
  );
}

export default function ForoTema() {
  const { id } = useParams();
  const tema = useDatos(`/forums/topics/${id}`);
  const estado = useDatos('/forums/status');
  const [respuesta, setRespuesta] = useState('');
  const [apoyo, setApoyo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if (tema.cargando && !tema.datos) return <Cargando />;
  if (tema.error) return <MensajeError error={tema.error} />;
  const puedePublicar = estado.datos?.rulesAccepted && !estado.datos?.suspendedUntil;

  async function responder(evento) {
    evento.preventDefault();
    const resultado = await ejecutar(() => api.post(`/forums/topics/${id}/posts`, { body: respuesta }));
    if (!resultado) return;
    setRespuesta('');
    setApoyo(resultado.data.support || '');
    tema.recargar();
  }

  return (
    <>
      <Link className="volver" to={`/foros/${tema.datos.room.slug}`}>← Volver a la sala</Link>
      <h1>{tema.datos.title}</h1>
      <EstadoForo estado={estado} />
      <ol className="lista-mensajes">
        {tema.datos.posts.map((post) => <Mensaje key={`${post.id}-${post.body}`} post={post} alCambiar={tema.recargar} />)}
      </ol>
      {apoyo && <p className="aviso info" role="status">{apoyo}</p>}
      {puedePublicar && (
        <form className="tarjeta" onSubmit={responder}>
          <Campo etiqueta="Tu respuesta" tipo="textarea" filas={3} valor={respuesta} alCambiar={setRespuesta} required minLength={2} maxLength={4000} />
          <button type="submit" className="boton" disabled={enviando}>Responder</button>
          <MensajeError error={error} />
        </form>
      )}
    </>
  );
}
