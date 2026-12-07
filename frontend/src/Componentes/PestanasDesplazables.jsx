import { useLayoutEffect, useRef, useState } from 'react';

// Mantiene visible la pestaña seleccionada sin desplazar verticalmente la página.
export default function PestanasDesplazables({ etiqueta, activa, children, ...resto }) {
  const barra = useRef(null);
  const [hayMas, setHayMas] = useState(false);
  useLayoutEffect(() => {
    const elemento = barra.current;
    if (!elemento) return undefined;
    const actualizar = () => setHayMas(elemento.scrollLeft + elemento.clientWidth < elemento.scrollWidth - 2);
    const seleccionada = elemento.querySelector('[aria-current="page"], .active');
    if (seleccionada) {
      const visible = elemento.getBoundingClientRect();
      const actual = seleccionada.getBoundingClientRect();
      const margen = elemento.scrollWidth > elemento.clientWidth ? 34 : 0;
      if (actual.left < visible.left) elemento.scrollLeft -= visible.left - actual.left;
      if (actual.right > visible.right - margen) elemento.scrollLeft += actual.right - visible.right + margen;
    }
    actualizar();
    elemento.addEventListener('scroll', actualizar, { passive: true });
    window.addEventListener('resize', actualizar);
    return () => { elemento.removeEventListener('scroll', actualizar); window.removeEventListener('resize', actualizar); };
  }, [activa]);
  return <div className="pestanas-desplazables" data-hay-mas={hayMas || undefined}>
    <nav ref={barra} className="pestanas" aria-label={etiqueta} {...resto}>{children}</nav>
  </div>;
}
