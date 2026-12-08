import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { disponibleSinConexion, estaDescargado, formatoTamano, guardarSinConexion } from '../services/librosSinConexion.js';
import { LICENCIAS } from '../utils/biblioteca.js';

// Biblioteca virtual (Parte G): solo libros con licencia que permita distribuirlos.

function SubirLibro({ maxMb, esAdmin, alSubir }) {
  const vacio = { title: '', authors: '', subject: '', level: '', language: 'Español', year: '', description: '', license: '', licenseNotes: '', source: '', allowDownload: true };
  const [datos, setDatos] = useState(vacio);
  const [archivo, setArchivo] = useState(null);
  const [portada, setPortada] = useState(null);
  const [listo, setListo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function enviar(evento) {
    evento.preventDefault();
    const formulario = new FormData();
    for (const [clave, valor] of Object.entries(datos)) formulario.append(clave, String(valor));
    formulario.append('book', archivo);
    if (portada) formulario.append('cover', portada);
    if (await ejecutar(() => api.upload('/library/books', formulario))) {
      setDatos(vacio);
      setArchivo(null);
      setPortada(null);
      evento.target.reset();
      setListo(esAdmin ? 'Libro publicado.' : 'Libro enviado: la administración lo revisará antes de publicarlo.');
      alSubir();
    }
  }

  return (
    <form className="tarjeta formulario" onSubmit={enviar}>
      <p className="tenue pequeno">Solo libros que se puedan distribuir: dominio público, licencias abiertas, publicaciones de tu institución o con licencia institucional. Sin licencia válida no se publica.</p>
      <div className="campo">
        <label htmlFor="archivo-libro">Archivo del libro (PDF o EPUB, hasta {maxMb} MB)</label>
        <input id="archivo-libro" type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" required onChange={(evento) => setArchivo(evento.target.files?.[0] ?? null)} />
      </div>
      <div className="fila-formulario">
        <Campo etiqueta="Título" valor={datos.title} alCambiar={cambiar('title')} required minLength={2} maxLength={200} />
        <Campo etiqueta="Autoría" valor={datos.authors} alCambiar={cambiar('authors')} required minLength={2} maxLength={300} />
      </div>
      <div className="fila-formulario">
        <Campo etiqueta="Materia (opcional)" valor={datos.subject} alCambiar={cambiar('subject')} maxLength={80} />
        <Campo etiqueta="Nivel (opcional)" valor={datos.level} alCambiar={cambiar('level')} maxLength={80} />
        <Campo etiqueta="Idioma" valor={datos.language} alCambiar={cambiar('language')} required maxLength={40} />
        <Campo etiqueta="Año (opcional)" tipo="number" min={1000} max={2100} valor={datos.year} alCambiar={cambiar('year')} />
      </div>
      <Campo etiqueta="Descripción (opcional)" tipo="textarea" filas={2} valor={datos.description} alCambiar={cambiar('description')} maxLength={4000} />
      <Campo etiqueta="Licencia" tipo="select" valor={datos.license} alCambiar={(valor) => setDatos((previo) => ({ ...previo, license: valor, allowDownload: valor !== 'institutional_license' }))} required
        opciones={[{ valor: '', texto: 'Elige la licencia' }, ...LICENCIAS.map(([valor, texto]) => ({ valor, texto }))]} />
      <Campo etiqueta={datos.license === 'institutional_own' ? 'Fuente (opcional)' : 'Fuente (sitio, editorial o repositorio)'} valor={datos.source} alCambiar={cambiar('source')} required={datos.license !== 'institutional_own'} maxLength={500} />
      <Campo etiqueta="Notas de la licencia (opcional)" valor={datos.licenseNotes} alCambiar={cambiar('licenseNotes')} maxLength={500} ayuda="Por ejemplo, la atribución que pide la licencia." />
      <label className="casilla"><input type="checkbox" checked={datos.allowDownload} onChange={(evento) => setDatos({ ...datos, allowDownload: evento.target.checked })} /> La licencia permite descargarlo (si no, queda «solo lectura en línea»)</label>
      <div className="campo">
        <label htmlFor="portada-libro">Portada (opcional, PNG, JPG o WebP de hasta 2 MB)</label>
        <input id="portada-libro" type="file" accept="image/png,image/jpeg,image/webp" onChange={(evento) => setPortada(evento.target.files?.[0] ?? null)} />
      </div>
      <button type="submit" className="boton" disabled={enviando || !archivo}>{enviando ? 'Subiendo…' : esAdmin ? 'Publicar libro' : 'Enviar a revisión'}</button>
      {listo && <Aviso tipo="exito">{listo}</Aviso>}
      <MensajeError error={error} />
    </form>
  );
}

// Tarjeta de un libro con sus acciones según el rol y la licencia.
function Libro({ libro, usuario, cursos, revisa, alCambiar }) {
  const [guardado, setGuardado] = useState(() => estaDescargado(usuario.id, libro.id));
  const [mensaje, setMensaje] = useState('');
  const [curso, setCurso] = useState('');
  const [nota, setNota] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function descargar() {
    const respuesta = await ejecutar(() => api.post(`/library/books/${libro.id}/download-link`));
    if (!respuesta) return;
    // Enlace firmado de corta duración: el navegador lo descarga con la sesión.
    const enlace = document.createElement('a');
    enlace.href = respuesta.data.url;
    enlace.download = respuesta.data.fileName;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  }

  async function guardar() {
    if (await ejecutar(() => guardarSinConexion(usuario.id, libro))) {
      setGuardado(true);
      setMensaje('Guardado en este dispositivo: lo encuentras en «Mis libros descargados».');
    }
  }

  const revisar = (decision) => ejecutar(() => api.post(`/library/books/${libro.id}/review`, { decision, note: nota || undefined })).then((r) => r && alCambiar());
  const leible = libro.status === 'published' || revisa || libro.mine;

  return (
    <li className="tarjeta libro">
      {libro.coverUrl ? <img className="libro-portada" src={libro.coverUrl} alt="" loading="lazy" /> : <div className="libro-portada sin-portada" aria-hidden="true">{libro.format.toUpperCase()}</div>}
      <div className="libro-datos">
        <h2>{libro.title}</h2>
        <p className="pequeno">{libro.authors}{libro.year ? ` · ${libro.year}` : ''}</p>
        <p className="tenue pequeno">
          {[libro.subject, libro.level, libro.language, libro.format.toUpperCase(), formatoTamano(libro.sizeBytes)].filter(Boolean).join(' · ')}
        </p>
        <p className="pequeno">Licencia: {libro.licenseName}{libro.source ? ` · Fuente: ${libro.source}` : ''}{libro.submittedBy ? ` · Subido por ${libro.submittedBy}` : ''}</p>
        {!libro.allowDownload && <p className="pequeno"><span className="pildora">Solo lectura en línea</span></p>}
        {libro.status !== 'published' && <p className="pequeno"><span className="pildora">{{ pending: 'En revisión', rejected: 'Rechazado', archived: 'Archivado' }[libro.status]}</span>{libro.reviewNote ? ` · ${libro.reviewNote}` : ''}</p>}
        {revisa && <p className="tenue pequeno">{libro.readCount} lecturas · {libro.downloadCount} descargas</p>}
        <div className="acciones">
          {leible && <Link className="boton" to={`/biblioteca/libros/${libro.id}/leer`}>Leer</Link>}
          {libro.status === 'published' && libro.allowDownload && <button type="button" className="boton secundario" disabled={enviando} onClick={descargar}>Descargar archivo</button>}
          {libro.status === 'published' && libro.allowDownload && disponibleSinConexion() && (
            guardado ? <span className="pequeno texto-exito">Disponible sin conexión</span>
              : <button type="button" className="boton secundario" disabled={enviando} onClick={guardar}>Guardar para leer sin conexión</button>
          )}
        </div>
        {cursos.length > 0 && libro.status === 'published' && (
          <form className="fila-formulario" onSubmit={async (evento) => { evento.preventDefault(); if (await ejecutar(() => api.put(`/courses/${curso}/readings/${libro.id}`))) { setMensaje('Asignado como lectura del curso. Se avisó a los estudiantes.'); alCambiar(); } }}>
            <Campo etiqueta="Asignar como lectura de" tipo="select" valor={curso} alCambiar={setCurso} required
              opciones={[{ valor: '', texto: 'Elige un curso' }, ...cursos.filter((item) => !libro.courseIds.includes(item.id)).map((item) => ({ valor: String(item.id), texto: item.title }))]} />
            <button type="submit" className="boton secundario" disabled={enviando || !curso}>Asignar</button>
          </form>
        )}
        {revisa && libro.status === 'pending' && (
          <div className="revision-libro">
            <Campo etiqueta="Nota de revisión (obligatoria para rechazar)" valor={nota} alCambiar={setNota} maxLength={500} />
            <div className="acciones">
              <button type="button" className="boton" disabled={enviando} onClick={() => revisar('publish')}>Publicar</button>
              <button type="button" className="boton secundario" disabled={enviando || !nota.trim()} onClick={() => revisar('reject')}>Rechazar</button>
            </div>
          </div>
        )}
        {revisa && libro.status === 'published' && <button type="button" className="boton-texto" disabled={enviando} onClick={() => revisar('archive')}>Archivar</button>}
        {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
        <MensajeError error={error} />
      </div>
    </li>
  );
}

export default function Biblioteca() {
  const { usuario } = useSesion();
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [filtros, setFiltros] = useState({ q: '', subject: '', level: '', language: '', format: '', license: '', offline: false, sort: 'recent', status: '' });
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const consulta = new URLSearchParams(Object.entries({ ...filtros, page: pagina }).filter(([, valor]) => valor !== '' && valor !== false).map(([clave, valor]) => [clave, String(valor)]));
  const libros = useDatos(`/library/books?${consulta}`);
  const cursos = useDatos(usuario.role === 'teacher' ? '/courses?limit=100' : null);
  const cambiar = (campo) => (valor) => { setPagina(1); setFiltros((previo) => ({ ...previo, [campo]: valor })); };
  const datos = libros.datos;
  const misCursos = (Array.isArray(cursos.datos) ? cursos.datos : []).filter((curso) => curso.status !== 'archived');
  const opciones = (lista, todos) => [{ valor: '', texto: todos }, ...(lista ?? []).map((valor) => ({ valor, texto: valor }))];
  const conFiltros = Object.entries(filtros).some(([clave, valor]) => clave !== 'sort' && valor);
  const cantidadFiltros = Object.entries(filtros).filter(([clave, valor]) => clave === 'sort' ? valor !== 'recent' : Boolean(valor)).length;

  return (
    <>
      <header className="encabezado-pagina">
        <h1>Biblioteca</h1>
        <p className="tenue">Libros de tu institución para leer en línea y, si la licencia lo permite, descargar o guardar para leer sin conexión. Solo se cuentan lecturas y descargas por libro, nunca qué lee cada persona.</p>
        <Link to="/biblioteca/descargados">Mis libros descargados</Link>
      </header>
      {datos?.canUpload && (
        <Desplegable etiqueta={datos.canReview ? 'Subir libro' : 'Proponer un libro'}>
          <SubirLibro maxMb={datos.maxMb} esAdmin={datos.canReview} alSubir={libros.recargar} />
        </Desplegable>
      )}
      {(!datos || datos.total > 0 || conFiltros) && <>
      <button type="button" className="boton secundario filtros-biblioteca-alternar" aria-expanded={filtrosAbiertos}
        aria-controls="filtros-biblioteca" onClick={() => setFiltrosAbiertos((abiertos) => !abiertos)}>Filtros{cantidadFiltros > 0 ? ` (${cantidadFiltros})` : ''}</button>
      <form id="filtros-biblioteca" className={`filtros-biblioteca${filtrosAbiertos ? '' : ' cerrados-movil'}`} role="search" onSubmit={(evento) => { evento.preventDefault(); cambiar('q')(texto.trim()); }}>
        <Campo etiqueta="Buscar por título, autoría o tema" tipo="search" valor={texto} alCambiar={setTexto} maxLength={100} />
        <button type="submit" className="boton secundario">Buscar</button>
        <Campo etiqueta="Materia" tipo="select" valor={filtros.subject} alCambiar={cambiar('subject')} opciones={opciones(datos?.filters.subjects, 'Todas')} />
        <Campo etiqueta="Nivel" tipo="select" valor={filtros.level} alCambiar={cambiar('level')} opciones={opciones(datos?.filters.levels, 'Todos')} />
        <Campo etiqueta="Idioma" tipo="select" valor={filtros.language} alCambiar={cambiar('language')} opciones={opciones(datos?.filters.languages, 'Todos')} />
        <Campo etiqueta="Formato" tipo="select" valor={filtros.format} alCambiar={cambiar('format')} opciones={[{ valor: '', texto: 'Todos' }, { valor: 'pdf', texto: 'PDF' }, { valor: 'epub', texto: 'EPUB' }]} />
        <Campo etiqueta="Licencia" tipo="select" valor={filtros.license} alCambiar={cambiar('license')} opciones={[{ valor: '', texto: 'Todas' }, ...LICENCIAS.map(([valor, texto]) => ({ valor, texto }))]} />
        <Campo etiqueta="Ordenar" tipo="select" valor={filtros.sort} alCambiar={cambiar('sort')} opciones={[{ valor: 'recent', texto: 'Más recientes' }, { valor: 'title', texto: 'Título' }, { valor: 'popular', texto: 'Más leídos' }]} />
        {datos?.canReview && <Campo etiqueta="Estado" tipo="select" valor={filtros.status} alCambiar={cambiar('status')} opciones={[{ valor: '', texto: 'Todos' }, { valor: 'pending', texto: 'En revisión' }, { valor: 'published', texto: 'Publicados' }, { valor: 'rejected', texto: 'Rechazados' }, { valor: 'archived', texto: 'Archivados' }]} />}
        <label className="casilla"><input type="checkbox" checked={filtros.offline} onChange={(evento) => cambiar('offline')(evento.target.checked)} /> Disponible sin conexión</label>
      </form>
      </>}
      {libros.error && <>
        <MensajeError error={libros.error} />
        <button type="button" className="boton secundario" onClick={libros.recargar}>Reintentar</button>
      </>}
      {libros.cargando && <Cargando texto="Cargando el catálogo…" forma="tarjetas" />}
      {!libros.cargando && !libros.error && datos?.total === 0 && (conFiltros
        ? <Aviso>No hay libros con esos filtros.</Aviso>
        : <EstadoVacio titulo="La biblioteca está vacía" detalle={datos.canUpload ? 'Sube el primer libro con su licencia.' : 'Cuando la institución publique libros, aparecerán aquí.'} />)}
      {datos?.books.length > 0 && (
        <ul className="lista-libros">
          {datos.books.map((libro) => <Libro key={libro.id} libro={libro} usuario={usuario} cursos={misCursos} revisa={datos.canReview} alCambiar={libros.recargar} />)}
        </ul>
      )}
      {datos && datos.total > datos.pageSize && (
        <div className="paginacion">
          <button type="button" className="boton secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>Página {pagina} de {Math.ceil(datos.total / datos.pageSize)}</span>
          <button type="button" className="boton secundario" disabled={pagina * datos.pageSize >= datos.total} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>
      )}
    </>
  );
}
