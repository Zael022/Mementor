import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { colorDeCurso } from '../utils/cursos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Parte J1: página principal de quien aprende por cuenta propia.
// Muestra sus cursos del catálogo (Parte J2); sin matrículas, un estado vacío real que lleva al catálogo.
export default function AprendizInicio() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const preferenciasCatalogo = useDatos('/me/catalog-preferences');
  useEffect(() => {
    if (preferenciasCatalogo.datos?.status === 'pending') navegar('/aprendiz/preferencias', { replace: true });
  }, [navegar, preferenciasCatalogo.datos]);
  const pendiente = usuario.account?.guardianStatus === 'pending';
  const [correoResponsable, setCorreoResponsable] = useState('');
  const [reenviado, setReenviado] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();
  const cursos = useDatos('/courses?limit=50');

  async function reenviar(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post('/auth/guardian/resend', { guardianEmail: correoResponsable }));
    if (respuesta) setReenviado(true);
  }

  return (
    <>
      <h1>Hola, {usuario.displayName}</h1>
      <p><Link to="/aprendiz/cursos-para-ti">Cursos para ti</Link> · <Link to="/aprendiz/preferencias">Mis intereses de estudio</Link></p>
      {pendiente && (
        <section className="tarjeta" aria-labelledby="titulo-responsable">
          <h2 id="titulo-responsable">Falta la autorización de tu persona responsable</h2>
          <p>Le enviamos un correo para que autorice tu cuenta. Hasta entonces puedes entrar, pero no matricularte en cursos.</p>
          {reenviado ? <Aviso tipo="exito">Enviamos un enlace nuevo a {correoResponsable}.</Aviso> : (
            <form onSubmit={reenviar}>
              <Campo etiqueta="Correo de tu persona responsable" tipo="email" valor={correoResponsable} alCambiar={setCorreoResponsable} required
                ayuda="Puedes corregirlo si lo escribiste mal." />
              <MensajeError error={error} />
              <button type="submit" className="boton secundario" disabled={enviando} aria-busy={enviando}>{enviando ? 'Enviando…' : 'Reenviar la solicitud'}</button>
            </form>
          )}
        </section>
      )}
      <h2>Mis cursos</h2>
      {cursos.cargando && !cursos.datos && <Cargando />}
      <MensajeError error={cursos.error} />
      {cursos.datos?.length === 0 && (
        <EstadoVacio titulo="Todavía no estás en ningún curso" ilustracion="libro"
          detalle="Busca en el catálogo un curso abierto y matricúlate.">
          <Link className="boton" to="/catalogo">Ver el catálogo</Link>
        </EstadoVacio>
      )}
      {cursos.datos?.length > 0 && (
        <>
          <ul className="lista-cursos-aprendiz">
            {cursos.datos.map((curso) => (
              <li key={curso.id} className="tarjeta" style={{ borderInlineStart: `6px solid ${colorDeCurso(curso.id)}` }}>
                <Link to={`/aprendiz/cursos/${curso.id}`}>{curso.title}</Link>
              </li>
            ))}
          </ul>
          <p><Link className="enlace-tactil" to="/catalogo">Buscar más cursos en el catálogo</Link></p>
        </>
      )}
    </>
  );
}
