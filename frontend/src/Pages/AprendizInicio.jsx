import { useState } from 'react';
import { Link } from 'react-router-dom';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import RecorridoGuiado from '../Componentes/RecorridoGuiado.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { nombreVisible } from '../utils/nombres.js';
import { useDatos } from '../hooks/useDatos.js';
import { colorDeCurso } from '../utils/cursos.js';
import { textoPrecio } from '../utils/catalogo.js';

// Parte J4: sugerencias de temas para empezar (la persona puede escribir los suyos).
const TEMAS_SUGERIDOS = ['Programación', 'Inglés', 'Matemática', 'Excel', 'Diseño', 'Emprendimiento'];
import { useEnvio } from '../hooks/useEnvio.js';
import { useBienvenida } from '../hooks/useBienvenida.js';
import { api } from '../services/api.js';
import { RECORRIDO_BIENVENIDA } from '../utils/pasosBienvenida.js';

const ESTADO_DIAGNOSTICO = { in_progress: 'en curso', paused: 'en pausa', postponed: 'pospuesto' };

// Fase 5a: resumen de «Mi aprendizaje» (diagnóstico y ruta activa) en la página principal.
function MiAprendizaje() {
  const rutas = useDatos('/me/learning/routes');
  const diagnosticos = useDatos('/me/learning/diagnostics');
  const abierto = diagnosticos.datos?.find((diag) => ESTADO_DIAGNOSTICO[diag.status]);
  const ruta = rutas.datos?.find((item) => item.status === 'active');
  return (
    <section className="tarjeta aprendizaje-resumen" aria-labelledby="titulo-mi-aprendizaje">
      <h2 id="titulo-mi-aprendizaje">Mi aprendizaje</h2>
      <div className="aprendizaje-columnas">
        <div data-recorrido="diagnostico">
          <h3>Diagnóstico</h3>
          {abierto ? (
            <p>Tienes un diagnóstico de «{abierto.topic}» {ESTADO_DIAGNOSTICO[abierto.status]} ({abierto.answered} de {abierto.maxQuestions}). <Link to={`/aprendiz/diagnosticos/${abierto.id}`}>Retomarlo</Link></p>
          ) : <p className="tenue">Estima lo que ya sabes de un tema, sin nota y a tu ritmo.</p>}
          <Link className="enlace-tactil" to="/aprendiz/aprendizaje">{abierto ? 'Ver mi aprendizaje' : 'Hacer un diagnóstico'}</Link>
        </div>
        <div data-recorrido="ruta">
          <h3>Mi ruta</h3>
          {ruta ? (
            <>
              <p><Link to={`/aprendiz/rutas/${ruta.id}`}>{ruta.title}</Link></p>
              <BarraProgreso valor={ruta.progress.percent} etiqueta={`Avance de la ruta ${ruta.title}`} textoValor={`${ruta.progress.done} de ${ruta.progress.total} pasos`} mostrarPorcentaje />
            </>
          ) : <p className="tenue">Todavía no tienes una ruta. Puedes generarla con IA o armarla a mano.</p>}
          <Link className="enlace-tactil" to="/aprendiz/aprendizaje#rutas">{ruta ? 'Ver todas mis rutas' : 'Crear mi ruta'}</Link>
        </div>
      </div>
    </section>
  );
}

// Parte J1: página principal de quien aprende por cuenta propia.
// Muestra sus cursos del catálogo (Parte J2); sin matrículas, un estado vacío real que lleva al catálogo.
export default function AprendizInicio() {
  const { usuario } = useSesion();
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
  const nombre = nombreVisible(usuario.displayName, usuario.email, '');
  // El recorrido espera a que la página tenga sus secciones.
  const bienvenida = useBienvenida(!cursos.cargando && !intereses.cargando);
  const enPausa = ['paused', 'in_progress'].includes(bienvenida.estado?.status) && !bienvenida.abierto;
  const sinHacer = bienvenida.estado?.status === 'not_started' && !bienvenida.estado?.autoStart && !bienvenida.abierto;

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
      <h1 data-recorrido="bienvenida">Hola{nombre ? `, ${nombre}` : ''}</h1>
      {!nombre && <p>Agrega tu nombre en <Link to="/configuracion">Configuración</Link>.</p>}
      {(enPausa || sinHacer) && (
        <div className="aviso-recorrido" role="status">
          <span>{enPausa ? `Dejaste el recorrido de bienvenida en el paso ${(bienvenida.estado.step ?? 0) + 1} de ${bienvenida.estado.steps}.` : '¿Quieres un recorrido rápido por tu página?'}</span>
          <button type="button" className="boton secundario pequeno" onClick={bienvenida.retomar}>{enPausa ? 'Retomar el recorrido' : 'Ver el recorrido'}</button>
        </div>
      )}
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
      <MiAprendizaje />
      <h2 data-recorrido="cursos">Mis cursos</h2>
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
      <section className="tarjeta" aria-labelledby="titulo-intereses" data-recorrido="intereses">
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

      <section className="tarjeta organiza-estudio" aria-labelledby="titulo-organiza" data-recorrido="organizacion">
        <h2 id="titulo-organiza">Organiza tu estudio</h2>
        <ul className="lista-accesos">
          <li><Link to="/mi-espacio">Mi espacio</Link><span className="tenue pequeno">Pomodoro, metas y apuntes privados.</span></li>
          <li><Link to="/tarjetas">Tarjetas de estudio</Link><span className="tenue pequeno">Repaso espaciado de lo que quieras recordar.</span></li>
          <li><Link to="/aprendiz/aprendizaje">Mi aprendizaje</Link><span className="tenue pequeno">Perfil, diagnósticos, habilidades y rutas.</span></li>
        </ul>
      </section>

      <h2 data-recorrido="recomendaciones">Te puede interesar</h2>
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
      <RecorridoGuiado pasos={RECORRIDO_BIENVENIDA} abierto={bienvenida.abierto} indiceInicial={bienvenida.indiceInicial} conProgreso
        alCambiarPaso={bienvenida.alCambiarPaso} alPausar={bienvenida.alPausar} alSaltar={bienvenida.alSaltar} alTerminar={bienvenida.alTerminar}
        alCerrar={bienvenida.alPausar} />
    </>
  );
}
