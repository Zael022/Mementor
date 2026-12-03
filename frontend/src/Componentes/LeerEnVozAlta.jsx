import { useEffect, useState } from 'react';

// Parte J5b: lectura en voz alta con la síntesis de voz del navegador (sin IA ni servidor).
const textoPlano = (markdown) => String(markdown || '').replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*_`|-]+/g, ' ').replace(/\s+/g, ' ').trim();

export default function LeerEnVozAlta({ texto, titulo }) {
  const disponible = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  const [leyendo, setLeyendo] = useState(false);
  // Al salir de la página se detiene la lectura.
  useEffect(() => () => { if (disponible) window.speechSynthesis?.cancel(); }, [disponible]);
  if (!disponible || !texto) return null;

  function alternar() {
    if (leyendo) { window.speechSynthesis.cancel(); setLeyendo(false); return; }
    const voz = new window.SpeechSynthesisUtterance(`${titulo ? `${titulo}. ` : ''}${textoPlano(texto)}`);
    voz.lang = 'es';
    voz.onend = () => setLeyendo(false);
    voz.onerror = () => setLeyendo(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(voz);
    setLeyendo(true);
  }

  return (
    <button type="button" className="boton secundario pequeno" onClick={alternar} aria-pressed={leyendo}>
      {leyendo ? 'Detener la lectura' : 'Escuchar la lección'}
    </button>
  );
}
