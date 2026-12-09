import { useNavigate } from 'react-router-dom';
import { useSesion } from '../context/SesionContext.jsx';
import { nombreVisible } from '../utils/nombres.js';
import Avatar from './Avatar.jsx';
import { GrupoMenus, ListaMenu, OpcionMenu } from './MenuDesplegableAnimado.jsx';

// Menú de la cuenta: nombre, rol e institución siempre a mano, Configuración y cerrar sesión.
export default function MenuPerfil({ rolVisible, lado = 'abajo', className = '' }) {
  const { usuario, cerrarSesion } = useSesion();
  const navegar = useNavigate();
  const nombre = nombreVisible(usuario.displayName, usuario.email);
  return (
    <GrupoMenus className={`menu-perfil ${className}`} menus={[{
      id: 'perfil',
      etiqueta: `Tu cuenta: ${nombre}`,
      claseBoton: 'boton-perfil',
      lado,
      alineacion: 'final',
      radio: 16,
      boton: <Avatar nombre={nombre} url={usuario.avatarUrl} className="perfil-inicial" />,
      contenido: (
        <div className="menu-perfil-contenido">
          <div className="menu-perfil-cabecera">
            <Avatar nombre={nombre} url={usuario.avatarUrl} className="perfil-inicial" />
            <p><strong>{nombre}</strong><span>{rolVisible}{usuario.institutionName ? `, ${usuario.institutionName}` : ''}</span></p>
          </div>
          <ListaMenu etiqueta="Opciones de la cuenta">
            <OpcionMenu to="/configuracion">Configuración</OpcionMenu>
            <OpcionMenu peligro alElegir={async () => { if (await cerrarSesion()) navegar('/login'); }}>Cerrar sesión</OpcionMenu>
          </ListaMenu>
        </div>
      ),
    }]} />
  );
}
