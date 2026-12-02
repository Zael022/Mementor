import { useEffect, useRef, useState } from 'react';
import ePub from 'epubjs';

// Lector de EPUB con epub.js (se carga aparte). El contenido va en un marco aislado SIN scripts
// (allowScriptedContent: false), así un EPUB no puede ejecutar código dentro de MENTOR.
export default function LectorEpub({ bytes, posicionInicial, oscuro, alCambiarPagina, alActividad }) {
  const contenedor = useRef(null);
  const libro = useRef(null);
  const vista = useRef(null);
  const [letra, setLetra] = useState(100);
  const [ubicacion, setUbicacion] = useState('');
  const [error, setError] = useState('');
  const [termino, setTermino] = useState('');
  const [resultados, setResultados] = useState(null);
  const avisar = useRef(alCambiarPagina);
  avisar.current = alCambiarPagina;
  const actividad = useRef(alActividad);
  actividad.current = alActividad;

  useEffect(() => {
    let vivo = true;
    try {
      const nuevo = ePub(bytes.slice(0));
      libro.current = nuevo;
      const rendicion = nuevo.renderTo(contenedor.current, { width: '100%', height: '70vh', flow: 'paginated', allowScriptedContent: false, spread: 'none' });
      vista.current = rendicion;
      rendicion.themes.register('oscuro', { body: { background: '#1b1d2a !important', color: '#eceef7 !important' }, a: { color: '#9cc3ff !important' } });
      rendicion.display(posicionInicial || undefined).catch(() => rendicion.display());
      rendicion.on('relocated', (lugar) => {
        if (!vivo) return;
        const porcentaje = nuevo.locations.length() ? Math.round(nuevo.locations.percentageFromCfi(lugar.start.cfi) * 100) : null;
        setUbicacion(porcentaje != null ? `${porcentaje} %` : '');
        avisar.current?.(lugar.start.cfi, porcentaje);
        actividad.current?.();
      });
      rendicion.on('keyup', (evento) => {
        if (evento.key === 'ArrowRight') rendicion.next();
        if (evento.key === 'ArrowLeft') rendicion.prev();
      });
      nuevo.ready.then(() => nuevo.locations.generate(1600)).catch(() => {});
    } catch {
      setError('No se pudo abrir este EPUB.');
    }
    return () => { vivo = false; libro.current?.destroy(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes]);

  useEffect(() => { vista.current?.themes.fontSize(`${letra}%`); }, [letra]);
  useEffect(() => { vista.current?.themes.select(oscuro ? 'oscuro' : 'default'); }, [oscuro]);

  function teclas(evento) {
    if (evento.target.closest('input')) return;
    if (['ArrowRight', 'PageDown'].includes(evento.key)) { evento.preventDefault(); vista.current?.next(); }
    if (['ArrowLeft', 'PageUp'].includes(evento.key)) { evento.preventDefault(); vista.current?.prev(); }
  }

  async function buscar(evento) {
    evento.preventDefault();
    const texto = termino.trim();
    if (!texto || !libro.current) return;
    const encontrados = [];
    for (const item of libro.current.spine.spineItems) {
      await item.load(libro.current.load.bind(libro.current));
      encontrados.push(...item.find(texto).slice(0, 5));
      item.unload();
      if (encontrados.length >= 30) break;
    }
    setResultados(encontrados);
  }

  if (error) return <p className="aviso error" role="alert">{error}</p>;
  return (
    <div className={`lector lector-epub ${oscuro ? 'oscuro' : ''}`} onKeyDown={teclas}>
      <div className="lector-barra" role="toolbar" aria-label="Controles del lector">
        <button type="button" className="boton secundario" onClick={() => vista.current?.prev()}>Anterior</button>
        <span role="status">{ubicacion || 'Leyendo'}</span>
        <button type="button" className="boton secundario" onClick={() => vista.current?.next()}>Siguiente</button>
        <button type="button" className="boton-texto" aria-label="Letra más pequeña" onClick={() => setLetra((valor) => Math.max(70, valor - 10))}>A−</button>
        <span>{letra} %</span>
        <button type="button" className="boton-texto" aria-label="Letra más grande" onClick={() => setLetra((valor) => Math.min(200, valor + 10))}>A+</button>
        <form className="lector-busqueda" role="search" onSubmit={buscar}>
          <label className="solo-lector" htmlFor="buscar-epub">Buscar en el libro</label>
          <input id="buscar-epub" type="search" value={termino} onChange={(evento) => setTermino(evento.target.value)} placeholder="Buscar en el libro" maxLength={80} />
          <button type="submit" className="boton-texto">Buscar</button>
        </form>
      </div>
      {resultados && (
        <ul className="pequeno lector-resultados" aria-live="polite">
          {resultados.length === 0 && <li>No se encontró el texto.</li>}
          {resultados.map((item) => <li key={item.cfi}><button type="button" className="boton-texto" onClick={() => vista.current?.display(item.cfi)}>{item.excerpt.slice(0, 90)}</button></li>)}
        </ul>
      )}
      <div ref={contenedor} className="lector-hoja" tabIndex={0} aria-label="Contenido del libro. Usa las flechas para cambiar de página." />
    </div>
  );
}
