import { Link } from 'react-router-dom';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';

// Pantalla donde se ve cada informe antes de descargarlo, según el rol.
const VISTAS = {
  academic: { institution_admin: '/admin/analitica', auditor: '/auditoria/analitica' },
  audit: { institution_admin: '/admin/auditoria', platform_admin: '/admin/auditoria', auditor: '/auditoria/bitacora' },
  findings: { institution_admin: '/admin/hallazgos', auditor: '/auditoria/hallazgos' },
  support: { institution_admin: '/soporte', platform_admin: '/soporte' },
};

// Fase 4a: centro de informes. El servidor decide qué informes ve cada rol y arma cada CSV protegido contra fórmulas.
export default function Informes() {
  const { usuario } = useSesion();
  const informes = useDatos('/reports');
  return (
    <>
      <h1>Informes</h1>
      <p className="tenue">Descarga los datos en CSV para abrirlos en una hoja de cálculo. Cada archivo refleja solo lo que tu rol puede ver y los datos académicos van en agregado.</p>
      <MensajeError error={informes.error} />
      {informes.cargando && !informes.datos && <Cargando forma="lista" />}
      {informes.datos?.length === 0 && <EstadoVacio titulo="No hay informes para tu rol" />}
      <ul className="rejilla-informes">
        {informes.datos?.map((informe) => {
          const vista = VISTAS[informe.key]?.[usuario.role];
          return (
            <li key={informe.key} className="tarjeta">
              <h2>{informe.title}</h2>
              <p className="tenue">{informe.description}</p>
              <div className="acciones">
                <a className="boton" href={informe.href} download>Descargar CSV</a>
                {vista && <Link className="boton secundario" to={vista}>Ver en pantalla</Link>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
