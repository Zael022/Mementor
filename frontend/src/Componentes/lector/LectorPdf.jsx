import { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalWorkerOptions, PDFWorker, getDocument } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Lector de PDF con pdf.js (se carga aparte, solo al abrir un libro). Sin ejecutar código del PDF.
GlobalWorkerOptions.workerSrc = workerUrl;
// Un solo worker para toda la sesión: si se cargó con conexión, sigue sirviendo sin conexión.
let trabajador = null;
const obtenerTrabajador = () => { trabajador ??= new PDFWorker({ name: 'lector-mentor' }); return trabajador; };

export default function LectorPdf({ bytes, paginaInicial = 1, oscuro, alCambiarPagina, alActividad }) {
  const lienzo = useRef(null);
  const [documento, setDocumento] = useState(null);
  const [pagina, setPagina] = useState(Number(paginaInicial) || 1);
  const [zoom, setZoom] = useState(1.2);
  const [error, setError] = useState('');
  const [termino, setTermino] = useState('');
  const [resultados, setResultados] = useState(null);
  const tarea = useRef(null);

  useEffect(() => {
    let vivo = true;
    const carga = getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false, enableXfa: false, worker: obtenerTrabajador() });
    carga.promise.then((pdf) => {
      if (!vivo) return;
      setDocumento(pdf);
      setPagina((actual) => Math.min(Math.max(1, actual), pdf.numPages));
    }).catch(() => vivo && setError('No se pudo abrir este PDF.'));
    return () => { vivo = false; carga.destroy(); };
  }, [bytes]);

  useEffect(() => {
    if (!documento) return;
    let cancelado = false;
    documento.getPage(pagina).then((hoja) => {
      if (cancelado || !lienzo.current) return;
      const vista = hoja.getViewport({ scale: zoom * (window.devicePixelRatio || 1) });
      const canvas = lienzo.current;
      canvas.width = vista.width;
      canvas.height = vista.height;
      canvas.style.width = `${vista.width / (window.devicePixelRatio || 1)}px`;
      tarea.current?.cancel?.();
      tarea.current = hoja.render({ canvas, viewport: vista });
      tarea.current.promise.catch(() => {});
    });
    alCambiarPagina?.(pagina, documento.numPages);
    return () => { cancelado = true; };
  }, [documento, pagina, zoom, alCambiarPagina]);

  const ir = useCallback((destino) => {
    if (!documento) return;
    setPagina(Math.min(Math.max(1, destino), documento.numPages));
    alActividad?.();
  }, [documento, alActividad]);

  // Teclado: flechas y AvPág/RePág cambian de página; + y − cambian el zoom.
  function teclas(evento) {
    if (evento.target.closest('input')) return;
    if (['ArrowRight', 'PageDown'].includes(evento.key)) { evento.preventDefault(); ir(pagina + 1); }
    if (['ArrowLeft', 'PageUp'].includes(evento.key)) { evento.preventDefault(); ir(pagina - 1); }
    if (evento.key === '+' || evento.key === '=') setZoom((valor) => Math.min(3, valor + 0.2));
    if (evento.key === '-') setZoom((valor) => Math.max(0.6, valor - 0.2));
  }

  async function buscar(evento) {
    evento.preventDefault();
    const texto = termino.trim().toLocaleLowerCase('es');
    if (!documento || !texto) return;
    const paginas = [];
    for (let numero = 1; numero <= documento.numPages && paginas.length < 50; numero += 1) {
      const contenido = await (await documento.getPage(numero)).getTextContent();
      if (contenido.items.map((item) => item.str).join(' ').toLocaleLowerCase('es').includes(texto)) paginas.push(numero);
    }
    setResultados(paginas);
  }

  if (error) return <p className="aviso error" role="alert">{error}</p>;
  return (
    <div className={`lector lector-pdf ${oscuro ? 'oscuro' : ''}`} onKeyDown={teclas} onScroll={alActividad}>
      <div className="lector-barra" role="toolbar" aria-label="Controles del lector">
        <button type="button" className="boton secundario" onClick={() => ir(pagina - 1)} disabled={pagina <= 1}>Anterior</button>
        <span role="status">Página {pagina} de {documento?.numPages ?? '…'}</span>
        <button type="button" className="boton secundario" onClick={() => ir(pagina + 1)} disabled={!documento || pagina >= documento.numPages}>Siguiente</button>
        <button type="button" className="boton-texto" aria-label="Alejar" onClick={() => setZoom((valor) => Math.max(0.6, valor - 0.2))}>−</button>
        <span>{Math.round(zoom * 100)} %</span>
        <button type="button" className="boton-texto" aria-label="Acercar" onClick={() => setZoom((valor) => Math.min(3, valor + 0.2))}>+</button>
        <form className="lector-busqueda" role="search" onSubmit={buscar}>
          <label className="solo-lector" htmlFor="buscar-pdf">Buscar en el libro</label>
          <input id="buscar-pdf" type="search" value={termino} onChange={(evento) => setTermino(evento.target.value)} placeholder="Buscar en el libro" maxLength={80} />
          <button type="submit" className="boton-texto">Buscar</button>
        </form>
      </div>
      {resultados && (
        <p className="pequeno" role="status">
          {resultados.length ? 'Aparece en las páginas: ' : 'No se encontró el texto.'}
          {resultados.map((numero) => <button key={numero} type="button" className="boton-texto" onClick={() => ir(numero)}>{numero}</button>)}
        </p>
      )}
      <div className="lector-hoja" tabIndex={0} aria-label={`Página ${pagina} del libro. Usa las flechas para cambiar de página.`} onWheel={alActividad}>
        <canvas ref={lienzo} />
      </div>
    </div>
  );
}
