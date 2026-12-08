import { fechaHora } from '../utils/fechas.js';
import { nombreVisible } from '../utils/nombres.js';
import Avatar from './Avatar.jsx';

// Muestra los anuncios del curso, del más reciente al más antiguo.
export default function Anuncios({ lista, alBorrar, vacio = 'No hay anuncios por ahora.' }) {
  if (!lista) return null;
  if (lista.length === 0) return <p className="tenue">{vacio}</p>;

  return (
    <ul className="anuncios">
      {lista.map((anuncio) => (
        <li key={anuncio.id}>
          <Avatar nombre={nombreVisible(anuncio.author?.displayName, anuncio.author?.email, 'Docente')} url={anuncio.author?.avatarUrl} className="anuncio-avatar" />
          <div className="anuncio-contenido">
            <div className="anuncio-cabecera">
              <div>
                <strong>{anuncio.title}</strong>
                <span className="tenue pequeno">
                  {anuncio.courseTitle ? `${anuncio.courseTitle} · ` : ''}{anuncio.author ? `${nombreVisible(anuncio.author.displayName, anuncio.author.email, 'Docente')} · ` : ''}{fechaHora(anuncio.createdAt)}
                </span>
              </div>
              {alBorrar && <details className="anuncio-opciones"><summary aria-label={`Opciones de ${anuncio.title}`}>⋯</summary><button type="button" className="boton peligro" onClick={() => alBorrar(anuncio.id)}>Borrar</button></details>}
            </div>
            <p>{anuncio.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
