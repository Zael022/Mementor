import { lazy, Suspense } from 'react';
import Ilustracion from './Ilustracion.jsx';
import { useMascotasVisibles } from './Mascota.jsx';
import Pausa from './Pausa.jsx';

const Orbi = lazy(() => import('./Orbi.jsx'));

// Se muestra cuando todavía no hay registros. Con las mascotas visibles acompaña Orbi (estado «orbi»);
// con «mascota» (un estado de Pausa) el estado vacío es tranquilo. Si las mascotas están ocultas, vuelve la ilustración.
export default function EstadoVacio({ titulo, detalle, ilustracion, mascota, orbi = 'animo', children }) {
  const mascotas = useMascotasVisibles();
  let figura = <div className="figuras" aria-hidden="true"><i /><i /><i /></div>;
  if (ilustracion) figura = <Ilustracion tipo={ilustracion} />;
  if (mascotas && mascota) figura = <span className="ilustracion figura-mascota"><Pausa estado={mascota} ancho={96} parpadeo={false} viva /></span>;
  else if (mascotas && orbi) {
    figura = (
      <Suspense fallback={figura}>
        <span className="ilustracion figura-orbi" aria-hidden="true"><Orbi estado={orbi} ancho={96} animacion={1} parpadeo={false} viva /></span>
      </Suspense>
    );
  }
  return (
    <section className="estado-vacio">
      {figura}
      <h2>{titulo}</h2>
      {detalle && <p>{detalle}</p>}
      {children}
    </section>
  );
}
