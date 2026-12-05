import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { rutaInicial, useSesion } from '../context/SesionContext.jsx';
import Logo from './Logo.jsx';

// Parte J2: marco de las páginas que se ven sin iniciar sesión (catálogo público).
// Con sesión, la página ya está dentro del diseño de la app (DisenoCatalogo): solo va el contenido.
export default function MarcoPublico({ titulo, children }) {
  const { usuario } = useSesion();
  useEffect(() => { document.title = `${titulo} · MENTOR IA`; }, [titulo]);
  if (usuario) return <div className="catalogo-en-app">{children}</div>;
  return (
    <div className="marco-publico">
      <header className="marco-publico-cabecera">
        <Logo como={Link} to="/catalogo" aria-label="MENTOR IA, catálogo de cursos" />
        <nav aria-label="Cuenta">
          {usuario
            ? <Link className="boton secundario" to={rutaInicial(usuario.role)}>Mi página</Link>
            : <><Link className="enlace-tactil" to="/login">Iniciar sesión</Link> <Link className="boton" to="/registro">Crear cuenta</Link></>}
        </nav>
      </header>
      <main id="contenido" className="marco-publico-contenido">{children}</main>
    </div>
  );
}
