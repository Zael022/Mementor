import { BrowserRouter } from 'react-router-dom';
import Rutas from './Rutas/Rutas.jsx';
import LimiteErrores from './Componentes/LimiteErrores.jsx';
import Anunciador from './Componentes/Anunciador.jsx';
import AvisoSinConexion from './Componentes/AvisoSinConexion.jsx';
import { SesionProvider } from './context/SesionContext.jsx';
import Confirmaciones from './Componentes/Confirmaciones.jsx';
import TablasAdaptables from './Componentes/TablasAdaptables.jsx';
import OrbiGuardado from './Componentes/OrbiGuardado.jsx';

// Muestra las rutas principales; el límite de errores evita una pantalla en blanco si algo falla.
export default function App() {
  return (
    <BrowserRouter>
      <Confirmaciones><SesionProvider>
        <LimiteErrores><Rutas /></LimiteErrores>
        <Anunciador />
        <AvisoSinConexion />
        <TablasAdaptables />
        <OrbiGuardado />
      </SesionProvider></Confirmaciones>
    </BrowserRouter>
  );
}
