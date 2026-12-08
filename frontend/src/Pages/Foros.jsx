import { useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { fechaHora } from '../utils/fechas.js';
import EstadoForo from '../Componentes/EstadoForo.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import PestanasDesplazables from '../Componentes/PestanasDesplazables.jsx';

export default function Foros() {
  const { sala: salaRuta } = useParams();
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const salas = useDatos('/forums/rooms');
  // Parte J2b: el aprendiz público no tiene «sala de la institución»; entra a su primera Sala del catálogo.
  const sala = salaRuta ?? (usuario.role === 'learner' ? salas.datos?.rooms[0]?.slug : 'institucion');
  const estado = useDatos('/forums/status');
  const [texto, setTexto] = useState('');
  const [buscar, setBuscar] = useState('');
  // La página vuelve a 1 al cambiar de sala.
  const [paginacion, setPaginacion] = useState({ sala, pagina: 1 });
  const pagina = paginacion.sala === sala ? paginacion.pagina : 1;
  const setPagina = (valor) => setPaginacion({ sala, pagina: valor });
  const temas = useDatos(sala ? `/forums/rooms/${sala}/topics?page=${pagina}${buscar ? `&q=${encodeURIComponent(buscar)}` : ''}` : null);
  const [titulo, setTitulo] = useState('');
  const [cuerpo, setCuerpo] = useState('');
  const [apoyo, setApoyo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  if (salas.cargando && !salas.datos) return <Cargando />;
  if (salas.error) return <MensajeError error={salas.error} />;
  const docentes = salas.datos.audience === 'teachers';
  const catalogo = salas.datos.audience === 'learners';
  if (catalogo && !salas.datos.rooms.length) {
    return <EstadoVacio ilustracion="chat" titulo="Todavía no tienes salas" detalle="La Sala del catálogo se abre cuando te matriculas en un curso abierto." />;
  }
  const puedePublicar = estado.datos?.rulesAccepted && !estado.datos?.suspendedUntil;

  async function crear(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post(`/forums/rooms/${sala}/topics`, { title: titulo, body: cuerpo }));
    if (!respuesta) return;
    setTitulo('');
    setCuerpo('');
    if (respuesta.data.support) setApoyo(respuesta.data.support);
    else navegar(`/foros/temas/${respuesta.data.topicId}`);
    temas.recargar();
  }

  return (
    <>
      <header className="encabezado-pagina">
        <h1>{docentes ? 'Sala de docentes' : catalogo ? 'Sala del catálogo' : 'Sala de estudiantes'}</h1>
        <p className="tenue">{docentes ? 'Solo docentes de tu institución.' : catalogo
          ? 'Solo personas que llevan cursos abiertos de esta institución, aparte del alumnado del colegio.'
          : 'Solo estudiantes: el personal docente y la dirección no leen esta sala.'} La dirección solo revisa un mensaje si alguien lo reporta o hay una alerta grave.</p>
      </header>
      {salas.datos.rooms.length > 1 && (
        <>
          <div className="filtro-seleccion-movil">
            <Campo etiqueta="Sala" tipo="select" valor={sala} alCambiar={(slug) => navegar(`/foros/${slug}`)}
              opciones={salas.datos.rooms.map((item) => ({ valor: item.slug, texto: item.scope === 'institution' && !catalogo ? 'Toda la institución' : item.title }))} />
            <p className="tenue sala-actual">{salas.datos.rooms.find((item) => item.slug === sala && item.scope !== 'institution')?.title}</p>
          </div>
          <div className="filtro-pestanas-escritorio">
        <PestanasDesplazables etiqueta="Salas" activa={sala}>
          {salas.datos.rooms.map((item) => <NavLink key={item.slug} to={`/foros/${item.slug}`} className={sala === item.slug ? 'active' : undefined} aria-current={sala === item.slug ? 'page' : undefined} end>{item.scope === 'institution' && !catalogo ? 'Toda la institución' : item.title}</NavLink>)}
        </PestanasDesplazables>
          </div>
        </>
      )}
      <EstadoForo estado={estado} />
      {apoyo && <p className="aviso info" role="status">{apoyo}</p>}

      <form className="buscador-foro" role="search" onSubmit={(evento) => { evento.preventDefault(); setPagina(1); setBuscar(texto.trim()); }}>
        <Campo etiqueta="Buscar en esta sala" tipo="search" valor={texto} alCambiar={setTexto} maxLength={100} />
        <button type="submit" className="boton secundario">Buscar</button>
        {buscar && <button type="button" className="boton-texto" onClick={() => { setTexto(''); setBuscar(''); }}>Quitar búsqueda</button>}
      </form>

      {puedePublicar && (
        <Desplegable etiqueta="Nuevo tema" sugerirAbierto={temas.datos?.total === 0 && !buscar}>
          <form className="tarjeta redactar-tema" onSubmit={crear}>
            <Campo etiqueta="Título" valor={titulo} alCambiar={setTitulo} required minLength={3} maxLength={160} />
            <Campo etiqueta="Mensaje" tipo="textarea" filas={4} valor={cuerpo} alCambiar={setCuerpo} required minLength={2} maxLength={4000} />
            <button type="submit" className="boton" disabled={enviando}>Publicar</button>
            <MensajeError error={error} />
          </form>
        </Desplegable>
      )}

      <MensajeError error={temas.error} />
      {temas.cargando && !temas.datos && <Cargando forma="lista" />}
      {temas.datos?.total === 0 && (buscar
        ? <Aviso>No hay temas que coincidan con «{buscar}».</Aviso>
        : <EstadoVacio titulo="Todavía no hay temas" detalle="Abre el primero: una duda, un grupo de estudio o algo que quieras compartir con tu sala." />)}
      {temas.datos?.topics.length > 0 && (
        <ul className="lista-temas">
          {temas.datos.topics.map((tema) => (
            <li key={tema.id} className="tarjeta">
              <Link to={`/foros/temas/${tema.id}`}><strong>{tema.title}</strong></Link>
              <p className="tenue pequeno">{tema.author} · {tema.posts} {tema.posts === 1 ? 'mensaje' : 'mensajes'} · último {fechaHora(tema.lastPostAt)}</p>
            </li>
          ))}
        </ul>
      )}
      {temas.datos && temas.datos.total > temas.datos.pageSize && (
        <div className="paginacion">
          <button type="button" className="boton secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>Página {pagina} de {Math.ceil(temas.datos.total / temas.datos.pageSize)}</span>
          <button type="button" className="boton secundario" disabled={pagina * temas.datos.pageSize >= temas.datos.total} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>
      )}
    </>
  );
}
