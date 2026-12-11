import { useEffect, useId, useRef } from 'react';

// Ventana emergente sobre la página con el diálogo nativo: conserva el foco dentro,
// se cierra con «Cerrar» o Escape y devuelve el foco al botón que la abrió.
// Con cerrarAlTocarFuera también se cierra tocando el fondo (no conviene en formularios).
export default function VentanaEmergente({ titulo, subtitulo, alCerrar, cerrarAlTocarFuera = false, ancha = false, mostrarCerrar = true, className = '', children }) {
  const dialogo = useRef(null);
  const tituloId = useId();
  useEffect(() => {
    const anterior = document.activeElement;
    const elemento = dialogo.current;
    elemento.showModal?.();
    return () => { elemento.close?.(); anterior?.focus?.(); };
  }, []);
  return (
    <dialog ref={dialogo} className={`ventana-emergente${ancha ? ' ancha' : ''} ${className}`.trim()} aria-labelledby={tituloId}
      onCancel={(evento) => { evento.preventDefault(); alCerrar(); }}
      onClick={(evento) => { if (cerrarAlTocarFuera && evento.target === evento.currentTarget) alCerrar(); }}>
      <header className="ventana-emergente-cabecera">
        <div>
          <h2 id={tituloId}>{titulo}</h2>
          {subtitulo && <p className="tenue">{subtitulo}</p>}
        </div>
        {mostrarCerrar && <button type="button" className="boton secundario" onClick={alCerrar}>Cerrar</button>}
      </header>
      <div className="ventana-emergente-cuerpo">{children}</div>
    </dialog>
  );
}
