import { useLocation } from 'react-router-dom';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { rutaDeCurso } from '../utils/cursos.js';
import { patronCurso } from '../utils/navegacion.js';
import Icono from './Iconos.jsx';
import { GrupoIndicadores, MarcasIndicador, useSenalar } from './Indicadores.jsx';
import { GrupoMenus, ListaMenu, OpcionMenu } from './MenuDesplegableAnimado.jsx';
import MenuPerfil from './MenuPerfil.jsx';

// Clases en el menú flotante de la barra compacta.
function ClasesEnMenu() {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const cursos = useDatos('/courses?limit=100');
  if (cursos.cargando) return <p className="tenue pequeno menu-animado-nota">Cargando clases…</p>;
  if (cursos.error) return <p className="texto-error pequeno menu-animado-nota">No se pudieron cargar las clases.</p>;
  if (!cursos.datos?.length) return <p className="tenue pequeno menu-animado-nota">Aún no tienes clases.</p>;
  return (
    <ListaMenu etiqueta="Clases">
      {cursos.datos.map((curso) => (
        <OpcionMenu key={curso.id} to={rutaDeCurso(usuario.role, curso.id)} actual={patronCurso(usuario.role, curso.id).test(pathname)}>{curso.title}</OpcionMenu>
      ))}
    </ListaMenu>
  );
}

function EnlacesEnMenu({ modulo }) {
  const { pathname } = useLocation();
  if (modulo.id === 'clases') return <ClasesEnMenu />;
  return (
    <ListaMenu etiqueta={modulo.texto}>
      {modulo.enlaces.map((enlace) => (
        <OpcionMenu key={enlace.to} to={enlace.to} actual={pathname === enlace.to || pathname.startsWith(`${enlace.to}/`)}>{enlace.texto}</OpcionMenu>
      ))}
    </ListaMenu>
  );
}

// Botón de módulo en modo completo: elige qué muestra la barra contextual.
function BotonModulo({ modulo, activo, elegido, alElegir }) {
  const senalar = useSenalar(modulo.id);
  return (
    <button type="button" className={`boton-modulo ${elegido ? 'elegido' : ''}`} aria-pressed={elegido} aria-controls="barra-lateral"
      aria-label={modulo.texto} data-etiqueta={modulo.texto} onClick={() => alElegir(modulo.id)} {...senalar}>
      <MarcasIndicador clave={modulo.id} activo={activo} />
      <Icono nombre={modulo.icono} />
    </button>
  );
}

// Barra estrecha de iconos (componentes 01 y 13): módulos arriba; cuenta y plegado abajo.
// Compacta: cada módulo abre un menú flotante que se transforma al pasar de uno a otro (componente 12).
export default function RielModulos({ modulos, moduloRuta, seleccionado, alElegir, compacta, alternarCompacta, rolVisible }) {
  return (
    <div className="riel-modulos">
      {compacta ? (
        <nav aria-label="Módulos">
          <GrupoMenus className="riel-lista" orientacion="vertical" menus={modulos.map((modulo) => ({
            id: modulo.id,
            etiqueta: modulo.texto,
            claseBoton: `boton-modulo ${moduloRuta === modulo.id ? 'activo' : ''}`,
            lado: 'derecha',
            radio: 14,
            boton: <><span className="indicador-activo estatico" hidden={moduloRuta !== modulo.id} aria-hidden="true" /><Icono nombre={modulo.icono} /></>,
            contenido: (
              <div className="menu-modulo">
                <p className="menu-animado-titulo">{modulo.texto}</p>
                <EnlacesEnMenu modulo={modulo} />
              </div>
            ),
          }))} />
        </nav>
      ) : (
        <GrupoIndicadores id="riel" como="nav" aria-label="Módulos" className="riel-lista">
          {modulos.map((modulo) => (
            <BotonModulo key={modulo.id} modulo={modulo} activo={moduloRuta === modulo.id} elegido={seleccionado === modulo.id} alElegir={alElegir} />
          ))}
        </GrupoIndicadores>
      )}
      <div className="riel-pie">
        <button type="button" className="boton-modulo" onClick={alternarCompacta} aria-controls="barra-lateral" aria-expanded={!compacta}
          aria-label={compacta ? 'Desplegar panel' : 'Plegar panel'} data-etiqueta={compacta ? 'Desplegar panel' : 'Plegar panel'}>
          <Icono nombre="panel" />
        </button>
        <MenuPerfil rolVisible={rolVisible} lado="derecha" />
      </div>
    </div>
  );
}
