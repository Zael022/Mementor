import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { borrarDescargado, espacio, formatoTamano, listarDescargados, ultimoUsuario } from '../services/librosSinConexion.js';
import { confirmarAccion } from '../services/confirmacion.js';

// «Mis libros descargados» (Parte G). Funciona sin conexión: lee la lista y los archivos guardados en este dispositivo.
export default function LibrosDescargados({ sinConexion = false }) {
  const sesion = useSesion();
  const usuario = sesion?.usuario ?? ultimoUsuario();
  const [libros, setLibros] = useState(() => listarDescargados(usuario?.id));
  const [uso, setUso] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { espacio().then(setUso).catch(() => {}); }, [libros]);

  async function borrar(id) {
    if (!await confirmarAccion('¿Deseas borrar este libro del dispositivo?')) return;
    try { setLibros(await borrarDescargado(usuario?.id, id)); } catch (fallo) { setError(fallo); }
  }

  const base = sinConexion ? '/sin-conexion/libros' : '/biblioteca/libros';
  return (
    <>
      {!sinConexion && <Link className="volver" to="/biblioteca">← Volver a la biblioteca</Link>}
      <h1>Mis libros descargados</h1>
      <p className="tenue">Están guardados en este dispositivo y se pueden leer sin conexión. Al volver la conexión, tu avance se sincroniza.</p>
      {!navigator.onLine && <Aviso>Sin conexión: puedes leer estos libros. El resto de MENTOR necesita internet.</Aviso>}
      {uso && (
        <p className="pequeno">
          Espacio usado por MENTOR en este dispositivo: {formatoTamano(uso.usado)} de {formatoTamano(uso.cuota)} disponibles.
          {uso.persistente ? ' El navegador no los borrará por su cuenta.' : ' El navegador podría borrarlos si se queda sin espacio.'}
        </p>
      )}
      <MensajeError error={error} />
      {libros.length === 0 && <EstadoVacio titulo="No hay libros descargados" detalle="En la biblioteca, usa «Guardar para leer sin conexión» en los libros que lo permitan." />}
      <ul className="lista-simple libros-descargados">
        {libros.map((libro) => (
          <li key={libro.id}>
            <strong>{libro.title}</strong> <span className="tenue pequeno">{libro.authors} · {libro.format.toUpperCase()} · {formatoTamano(libro.sizeBytes)}</span>
            <div className="acciones">
              <Link className="boton" to={`${base}/${libro.id}/leer`}>Leer</Link>
              <button type="button" className="boton-texto" onClick={() => borrar(libro.id)}>Borrar del dispositivo</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
