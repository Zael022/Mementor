import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { NOMBRE_TIPO, TIPOS_CONTENIDO, diaLocal, sumarDias, terminosDe } from '../utils/busqueda.js';
import { enlaceElemento } from '../utils/enlacesCurso.js';
import { fechaHora } from '../utils/fechas.js';
import { nombreVisible } from '../utils/nombres.js';
import Campo from './Campo.jsx';
import Icono from './Iconos.jsx';
import { MensajeError } from './Estados.jsx';
import Resaltado from './Resaltado.jsx';

// Parámetros de la búsqueda en la URL (con prefijo «b» para no chocar con las pestañas del curso).
const PARAMS = ['bq', 'btipos', 'bmodulo', 'btema', 'bdesde', 'bhasta', 'bclase', 'bautor', 'barchivo', 'borden', 'bpagina'];
const ESPERA_MS = 300;
const POR_PAGINA = 20;

const esEditable = (elemento) => elemento && (elemento.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(elemento.tagName));

// Barra de búsqueda del curso: busca en todo lo publicado (y en los borradores, para quien gestiona).
export default function BuscadorCurso({ cursoId, rol }) {
  const [params, setParams] = useSearchParams();
  const entrada = useRef(null);
  const idResultados = useId();
  const [texto, setTexto] = useState(params.get('bq') || '');
  const [estado, setEstado] = useState({ cargando: false, error: null, respuesta: null });
  const [sesiones, setSesiones] = useState([]);

  const valor = (clave) => params.get(clave) || '';
  const activos = PARAMS.some((clave) => clave !== 'borden' && clave !== 'bpagina' && valor(clave));
  const tipos = valor('btipos') ? valor('btipos').split(',') : [];

  // Últimos parámetros conocidos: dos cambios seguidos (antes de volver a pintar) no se pisan entre sí.
  const ultimos = useRef(params);
  useEffect(() => { ultimos.current = params; }, [params]);

  // Cambia parámetros de la búsqueda sin tocar los demás de la página; cualquier filtro vuelve a la página 1.
  const actualizar = (cambios, { reiniciarPagina = true } = {}) => {
    const siguientes = new URLSearchParams(ultimos.current);
    for (const [clave, nuevo] of Object.entries(cambios)) {
      if (nuevo === '' || nuevo === null || nuevo === undefined || nuevo === false) siguientes.delete(clave);
      else siguientes.set(clave, String(nuevo));
    }
    if (reiniciarPagina && !('bpagina' in cambios)) siguientes.delete('bpagina');
    ultimos.current = siguientes;
    setParams(siguientes, { replace: true });
  };

  // Espera corta al escribir antes de buscar.
  useEffect(() => {
    if (texto === (params.get('bq') || '')) return undefined;
    const temporizador = setTimeout(() => actualizar({ bq: texto.trim() }), ESPERA_MS);
    return () => clearTimeout(temporizador);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  // Atajo «/» para enfocar la barra (si no se está escribiendo en otro campo).
  useEffect(() => {
    const alPulsar = (evento) => {
      if (evento.key !== '/' || evento.ctrlKey || evento.metaKey || evento.altKey || esEditable(evento.target)) return;
      evento.preventDefault();
      entrada.current?.focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, []);

  // Clases del curso para el filtro «Lo de una clase».
  useEffect(() => {
    let vigente = true;
    api.get(`/courses/${cursoId}/sessions`).then((respuesta) => { if (vigente) setSesiones(respuesta.data || []); }).catch(() => {});
    return () => { vigente = false; };
  }, [cursoId]);

  const consulta = useMemo(() => {
    const p = new URLSearchParams();
    const mapa = { bq: 'q', btipos: 'types', bmodulo: 'moduleId', btema: 'topicId', bdesde: 'from', bhasta: 'to', bclase: 'sessionId', bautor: 'authorId', barchivo: 'withFile', borden: 'order', bpagina: 'page' };
    for (const [local, remoto] of Object.entries(mapa)) if (params.get(local)) p.set(remoto, params.get(local));
    p.set('limit', String(POR_PAGINA));
    return p.toString();
  }, [params]);

  useEffect(() => {
    if (!activos) { setEstado({ cargando: false, error: null, respuesta: null }); return undefined; }
    const control = new AbortController();
    setEstado((previo) => ({ ...previo, cargando: true, error: null }));
    api.get(`/courses/${cursoId}/search?${consulta}`, { signal: control.signal })
      .then((respuesta) => setEstado({ cargando: false, error: null, respuesta }))
      .catch((error) => { if (error.name !== 'AbortError') setEstado({ cargando: false, error, respuesta: null }); });
    return () => control.abort();
  }, [cursoId, consulta, activos]);

  const respuesta = estado.respuesta;
  const opciones = respuesta?.options;
  const terminos = terminosDe(valor('bq'));
  const hoy = diaLocal();
  const lunes = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return diaLocal(d); })();
  const primeroMes = `${hoy.slice(0, 8)}01`;
  const atajos = [
    { texto: 'Esta semana', desde: lunes, hasta: hoy },
    { texto: 'Este mes', desde: primeroMes, hasta: hoy },
    ...(opciones?.courseStart ? [{ texto: 'Inicio del curso', desde: opciones.courseStart, hasta: sumarDias(opciones.courseStart, 13) }] : []),
  ];

  const alternarTipo = (id) => {
    const siguientes = tipos.includes(id) ? tipos.filter((tipo) => tipo !== id) : [...tipos, id];
    actualizar({ btipos: siguientes.join(',') });
  };
  const limpiar = () => {
    setTexto('');
    actualizar(Object.fromEntries(PARAMS.map((clave) => [clave, ''])));
    entrada.current?.focus();
  };

  // Agrupa la página actual por tipo, en el orden de TIPOS_CONTENIDO.
  const grupos = TIPOS_CONTENIDO
    .map((tipo) => ({ ...tipo, items: (respuesta?.data || []).filter((item) => item.type === tipo.id) }))
    .filter((grupo) => grupo.items.length);
  const temasDelModulo = (opciones?.topics || []).filter((tema) => !valor('bmodulo') || String(tema.moduleId) === valor('bmodulo'));
  const total = respuesta?.meta?.total ?? 0;
  const pagina = respuesta?.meta?.page ?? 1;
  const paginas = respuesta?.meta?.totalPages ?? 1;

  return (
    <section className="buscador-curso" aria-label="Búsqueda en el curso">
      <form role="search" className="buscador-barra" onSubmit={(evento) => { evento.preventDefault(); actualizar({ bq: texto.trim() }); }}>
        <label htmlFor={`${idResultados}-q`}>Buscar en el curso</label>
        <div className="buscador-entrada">
          <input ref={entrada} id={`${idResultados}-q`} type="search" value={texto} maxLength={100} autoComplete="off"
            placeholder="Buscar en el curso" aria-keyshortcuts="/" aria-controls={idResultados}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={(evento) => { if (evento.key === 'Escape' && texto) { evento.preventDefault(); setTexto(''); } }} />
          <kbd aria-hidden="true" title="Atajo de teclado">/</kbd>
          <button type="submit" className="boton buscador-enviar"><Icono nombre="buscar" /><span>Buscar</span></button>
        </div>
      </form>

      <div className="chips" role="group" aria-label="Tipo de contenido">
        {TIPOS_CONTENIDO.map((tipo) => (
          <button key={tipo.id} type="button" className={`chip ${tipos.includes(tipo.id) ? 'activo' : ''}`} aria-pressed={tipos.includes(tipo.id)} onClick={() => alternarTipo(tipo.id)}>
            {tipo.texto}{respuesta && respuesta.counts?.[tipo.id] ? ` (${respuesta.counts[tipo.id]})` : ''}
          </button>
        ))}
      </div>

      <details className="buscador-filtros" open={['bmodulo', 'btema', 'bdesde', 'bhasta', 'bclase', 'bautor', 'barchivo'].some(valor) || undefined}>
        <summary>Más filtros</summary>
        <div className="buscador-rejilla">
          <Campo etiqueta="Módulo" tipo="select" valor={valor('bmodulo')} alCambiar={(nuevo) => actualizar({ bmodulo: nuevo, btema: '' })}
            opciones={[{ valor: '', texto: 'Todos' }, ...(opciones?.modules || []).map((item) => ({ valor: String(item.id), texto: item.title }))]} />
          <Campo etiqueta="Tema" tipo="select" valor={valor('btema')} alCambiar={(nuevo) => actualizar({ btema: nuevo })}
            opciones={[{ valor: '', texto: 'Todos' }, ...temasDelModulo.map((item) => ({ valor: String(item.id), texto: item.title }))]} />
          <Campo etiqueta="Desde" tipo="date" valor={valor('bdesde')} max={valor('bhasta') || undefined} alCambiar={(nuevo) => actualizar({ bdesde: nuevo })} />
          <Campo etiqueta="Hasta" tipo="date" valor={valor('bhasta')} min={valor('bdesde') || undefined} alCambiar={(nuevo) => actualizar({ bhasta: nuevo })} />
          <Campo etiqueta="Lo de una clase" tipo="select" valor={valor('bclase')} alCambiar={(nuevo) => actualizar({ bclase: nuevo })}
            opciones={[{ valor: '', texto: 'Cualquier día' }, ...sesiones.map((item) => ({ valor: String(item.id), texto: `${item.title} · ${fechaHora(item.startsAt)}` }))]} />
          <Campo etiqueta="Publicado por" tipo="select" valor={valor('bautor')} alCambiar={(nuevo) => actualizar({ bautor: nuevo })}
            opciones={[{ valor: '', texto: 'Cualquier persona' }, ...(opciones?.authors || []).map((item) => ({ valor: String(item.id), texto: nombreVisible(item.name, item.email) }))]} />
          <Campo etiqueta="Orden" tipo="select" valor={valor('borden') || 'newest'} alCambiar={(nuevo) => actualizar({ borden: nuevo === 'newest' ? '' : nuevo })}
            opciones={[{ valor: 'newest', texto: 'Más reciente primero' }, { valor: 'oldest', texto: 'Más antiguo primero' }, { valor: 'relevance', texto: 'Más parecido primero' }]} />
          <label className="casilla buscador-archivo">
            <input type="checkbox" checked={valor('barchivo') === '1'} onChange={(evento) => actualizar({ barchivo: evento.target.checked ? '1' : '' })} />
            Solo con archivo adjunto
          </label>
        </div>
        <div className="chips" role="group" aria-label="Atajos de fecha">
          {atajos.map((atajo) => (
            <button key={atajo.texto} type="button" className={`chip ${valor('bdesde') === atajo.desde && valor('bhasta') === atajo.hasta ? 'activo' : ''}`}
              aria-pressed={valor('bdesde') === atajo.desde && valor('bhasta') === atajo.hasta} onClick={() => actualizar({ bdesde: atajo.desde, bhasta: atajo.hasta })}>{atajo.texto}</button>
          ))}
        </div>
      </details>

      <div id={idResultados} className="buscador-resultados">
        <p className="buscador-estado" aria-live="polite">
          {activos && !estado.cargando && respuesta && (total === 1 ? '1 resultado' : `${total} resultados`)}
          {activos && estado.cargando && 'Buscando…'}
        </p>
        {activos && <button type="button" className="boton-texto" onClick={limpiar}>Limpiar filtros</button>}
        <MensajeError error={estado.error} />
        {activos && respuesta && total === 0 && (
          <p className="buscador-vacio">
            {valor('bq') ? <>No encontramos nada con «{valor('bq')}». Prueba con otra palabra o quita filtros.</> : 'No hay nada publicado con estos filtros. Prueba quitando alguno.'}
          </p>
        )}
        {grupos.map((grupo) => (
          <section key={grupo.id} className="buscador-grupo" aria-label={grupo.texto}>
            <h3>{grupo.texto}</h3>
            <ul>
              {grupo.items.map((item) => (
                <li key={`${item.type}-${item.id}`} className={`resultado-busqueda tipo-${item.type}`}>
                  <Link to={enlaceElemento({ ...item, courseId: cursoId }, rol)}>
                    <span className="resultado-tipo">{NOMBRE_TIPO[item.type]}{item.draft ? ' · Borrador' : ''}</span>
                    <span className="resultado-titulo"><Resaltado texto={item.title} terminos={terminos} /></span>
                  </Link>
                  {item.snippet && <p className="resultado-fragmento"><Resaltado texto={item.snippet} terminos={terminos} /></p>}
                  <ul className="meta">
                    <li>{item.publishedAt ? `Publicado ${fechaHora(item.publishedAt)}` : 'Sin publicar'}</li>
                    {item.publishedAt && new Date(item.updatedAt) - new Date(item.publishedAt) > 60000 && <li>Actualizado el {fechaHora(item.updatedAt)}</li>}
                    {item.moduleTitle && <li>{item.moduleTitle} · {item.topicTitle}</li>}
                    {item.lessonTitle && <li>Lección: {item.lessonTitle}</li>}
                    {item.fileName && <li>Archivo: <Resaltado texto={item.fileName} terminos={terminos} /></li>}
                    {item.dueAt && <li>Vence {fechaHora(item.dueAt)}</li>}
                    {item.startsAt && <li>Clase {fechaHora(item.startsAt)}</li>}
                    {item.author && <li>Por {nombreVisible(item.author.name, item.author.email)}</li>}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {activos && paginas > 1 && (
          <nav className="fila-formulario buscador-paginas" aria-label="Páginas de resultados">
            <button type="button" className="boton secundario" disabled={pagina <= 1} onClick={() => actualizar({ bpagina: pagina - 1 }, { reiniciarPagina: false })}>Anterior</button>
            <span>Página {pagina} de {paginas}</span>
            <button type="button" className="boton secundario" disabled={pagina >= paginas} onClick={() => actualizar({ bpagina: pagina + 1 }, { reiniciarPagina: false })}>Siguiente</button>
          </nav>
        )}
      </div>
    </section>
  );
}
