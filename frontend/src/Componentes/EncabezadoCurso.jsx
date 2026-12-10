import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSesion } from '../context/SesionContext.jsx';
import { colorDeCurso } from '../utils/cursos.js';
import PestanasDesplazables from './PestanasDesplazables.jsx';
import BuscadorCurso from './BuscadorCurso.jsx';
import { Insignia } from './Estados.jsx';
import { PESTANAS_GESTION, PESTANAS_SOLO_DOCENTE } from '../utils/navegacion.js';

// Devuelve la ruta base de gestión según el rol.
export function useBaseGestion() {
  const { usuario } = useSesion();
  return usuario.role === 'teacher' ? '/docente' : '/admin';
}


// Banner con el color de la clase y las pestañas de gestión.
export default function EncabezadoCurso({ curso }) {
  const base = useBaseGestion();
  const { usuario } = useSesion();
  const raiz = `${base}/cursos/${curso.id}`;
  const { pathname } = useLocation();

  return (
    <header className="encabezado-curso">
      <Link to={`${base}/cursos`} className="volver">← Volver a las clases</Link>
      <div className="banner banner-clase" style={{ '--color-clase': colorDeCurso(curso.id) }}>
        <div>
          <span className="pildora clara">{curso.code}</span>
          <h1>{curso.title} <Insignia estado={curso.status} /></h1>
          {curso.description && <p>{curso.description}</p>}
        </div>
        {usuario.role === 'teacher' && <Link className="boton secundario" to={`/docente/tutor/${curso.id}`}>Probar tutor</Link>}
      </div>
      <BuscadorCurso cursoId={curso.id} rol={usuario.role} />
      <PestanasDesplazables etiqueta="Secciones de la clase" activa={pathname}>
        {/* «Dedicación» y «Retroalimentación» solo para el docente del curso (la administración no las ve). */}
        {[...PESTANAS_GESTION, ...(usuario.role === 'teacher' ? PESTANAS_SOLO_DOCENTE : [])].map(([ruta, texto]) => <NavLink key={ruta} to={`${raiz}/${ruta}`}>{texto}</NavLink>)}
      </PestanasDesplazables>
    </header>
  );
}
