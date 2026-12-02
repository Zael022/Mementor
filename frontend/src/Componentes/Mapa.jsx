import { Component, lazy, Suspense } from 'react';

// Envoltorio que carga el mapa (Leaflet) solo cuando se necesita, sin afectar la carga inicial.
const MapaLugar = lazy(() => import('./MapaLugar.jsx'));

// Si el mapa falla, la información sigue disponible como texto.
class SinMapa extends Component {
  constructor(props) {
    super(props);
    this.state = { fallo: false };
  }

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    if (this.state.fallo) return <p className="tenue pequeno" role="status">No se pudo mostrar el mapa. La dirección y las indicaciones siguen disponibles como texto.</p>;
    return this.props.children;
  }
}

export default function Mapa(props) {
  return (
    <SinMapa>
      <Suspense fallback={<div className="mapa-lugar cargando-mapa" role="status">Cargando mapa…</div>}>
        <MapaLugar {...props} />
      </Suspense>
    </SinMapa>
  );
}
