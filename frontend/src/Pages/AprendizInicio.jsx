import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { colorDeCurso } from '../utils/cursos.js';
import { textoPrecio } from '../utils/catalogo.js';

// Parte J4: sugerencias de temas para empezar (la persona puede escribir los suyos).
const TEMAS_SUGERIDOS = ['Programación', 'Inglés', 'Matemática', 'Excel', 'Diseño', 'Emprendimiento'];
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
  const recomendaciones = useDatos('/catalog/recommendations');
  const intereses = useDatos('/me/interests');
  const [editando, setEditando] = useState(false);
  const [temas, setTemas] = useState('');
  const guardado = useEnvio();

  async function guardarIntereses(evento) {
    evento.preventDefault();
    const lista = temas.split(',').map((tema) => tema.trim()).filter(Boolean);
    if (await guardado.ejecutar(() => api.put('/me/interests', { interests: lista }))) {
      setEditando(false); intereses.recargar(); recomendaciones.recargar();
    }
  }
  const abrirEdicion = () => { setTemas((intereses.datos?.interests || []).join(', ')); setEditando(true); };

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

      {/* Parte J4: recomendaciones con su porqué, según intereses declarados y cursos que tomó. */}
      <section className="tarjeta" aria-labelledby="titulo-intereses">
        <h2 id="titulo-intereses">Me interesa</h2>
        {!editando && (
          <>
            <p>{intereses.datos?.interests?.length ? intereses.datos.interests.join(', ') : <span className="tenue">Todavía no indicas temas. Es opcional: sirve para recomendarte cursos.</span>}</p>
            <button type="button" className="boton secundario" onClick={abrirEdicion}>{intereses.datos?.interests?.length ? 'Cambiar temas' : 'Elegir temas'}</button>
          </>
        )}
        {editando && (
          <form onSubmit={guardarIntereses}>
            <Campo etiqueta="Temas que te interesan (separados por comas)" valor={temas} alCambiar={setTemas} maxLength={420}
              ayuda="Hasta 10 temas. Déjalo vacío si prefieres no indicarlos." />
            <p className="acciones">
              {TEMAS_SUGERIDOS.map((tema) => (
                <button key={tema} type="button" className="boton secundario pequeno"
                  onClick={() => setTemas((previo) => (previo.toLowerCase().includes(tema.toLowerCase()) ? previo : [previo, tema].filter(Boolean).join(', ')))}>+ {tema}</button>
              ))}
            </p>
            <MensajeError error={guardado.error} />
            <div className="acciones">
              <button type="submit" className="boton" disabled={guardado.enviando}>Guardar</button>
              <button type="button" className="boton secundario" onClick={() => setEditando(false)}>Cancelar</button>
            </div>
          </form>
        )}
      </section>

      <h2>Te puede interesar</h2>
      <MensajeError error={recomendaciones.error} />
      {recomendaciones.datos?.results?.length === 0 && (
        <p className="tenue">{recomendaciones.datos.needsInterests ? 'Elige temas que te interesen para recibir recomendaciones.' : 'Por ahora no hay cursos parecidos en el catálogo.'}</p>
      )}
      {recomendaciones.datos?.results?.length > 0 && (
        <ul className="rejilla-catalogo">
          {recomendaciones.datos.results.map((curso) => (
            <li key={curso.id} className="tarjeta tarjeta-catalogo">
              <h3><Link to={`/catalogo/${curso.id}`}>{curso.title}</Link></h3>
              <p className="tenue pequeno">{curso.institution} · {textoPrecio(curso.priceAmount, curso.currency)}</p>
              <p className="explicacion-busqueda">{curso.reason}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
