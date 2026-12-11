import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { fechaHoraCompleta } from '../utils/fechas.js';

const ESTADOS = {
  ok: { texto: 'Funciona', clase: 'active' },
  degraded: { texto: 'Con avisos', clase: 'draft' },
  down: { texto: 'Sin servicio', clase: 'disabled' },
  unknown: { texto: 'Sin comprobar', clase: 'pending' },
};

function EstadoServicio({ estado }) {
  const dato = ESTADOS[estado] || ESTADOS.unknown;
  return <span className={`insignia ${dato.clase}`}>{dato.texto}</span>;
}

const duracion = (segundos) => {
  const horas = Math.floor(segundos / 3600);
  return horas >= 24 ? `${Math.floor(horas / 24)} d ${horas % 24} h` : `${horas} h ${Math.floor((segundos % 3600) / 60)} min`;
};

// Fase 4a: estado de los servicios para la plataforma. Solo informa; no expone claves ni configuración.
export default function PlataformaSalud() {
  const salud = useDatos('/platform/health');
  const datos = salud.datos;
  return (
    <>
      <h1>Salud del sistema</h1>
      <p className="tenue">«Sin comprobar» significa que el servicio está configurado pero no se le hace una consulta de prueba, para no gastar cuota de IA ni de almacenamiento.</p>
      <MensajeError error={salud.error} />
      {salud.cargando && !datos && <Cargando forma="lista" />}
      {datos && (
        <>
          <div className="tarjeta salud-resumen" role="status">
            <span>Estado general: <EstadoServicio estado={datos.status} /></span>
            <span className="tenue pequeno">Comprobado el {fechaHoraCompleta(datos.checkedAt)} · API activa hace {duracion(datos.uptimeSeconds)}</span>
            <button type="button" className="boton secundario" disabled={salud.cargando} aria-busy={salud.cargando} onClick={salud.recargar}>
              {salud.cargando ? 'Comprobando…' : 'Volver a comprobar'}
            </button>
          </div>
          <ul className="rejilla-salud">
            {datos.services.map((servicio) => (
              <li key={servicio.key} className={`tarjeta servicio-salud estado-${servicio.status}`}>
                <h2>{servicio.name}</h2>
                <EstadoServicio estado={servicio.status} />
                {servicio.latencyMs !== undefined && <p className="tenue pequeno">Respuesta en {servicio.latencyMs} ms</p>}
                {servicio.detail && <p className="pequeno">{servicio.detail}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
