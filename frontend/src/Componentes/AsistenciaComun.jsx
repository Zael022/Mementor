import { nombreVisible } from '../utils/nombres.js';
import { fechaHora } from '../utils/fechas.js';

// Piezas compartidas de asistencia (Parte I): nombres de estados, totales y detalle por clase.
export const ESTADO_ASISTENCIA = {
  present: { texto: 'Asistencia', icono: '✓' },
  late: { texto: 'Tardía', icono: '◷' },
  absent: { texto: 'Ausencia', icono: '✕' },
  justified: { texto: 'Justificada', icono: '✓' },
  justified_pending: { texto: 'Justificada, en revisión', icono: '…' },
};
export const ESTADO_JUSTIFICACION = { pending: 'En revisión', accepted: 'Aceptada', rejected: 'Rechazada' };

// Fecha AAAA-MM-DD sin cambiar de día por la zona horaria.
export function diaLegible(dia) {
  if (!dia) return '';
  const [anio, mes, fecha] = dia.split('-').map(Number);
  return new Date(anio, mes - 1, fecha).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export const rutaComprobante = (id) => `/api/v1/justifications/${id}/proof`;

export function EstadoAsistencia({ estado }) {
  const datos = ESTADO_ASISTENCIA[estado] || { texto: estado, icono: '' };
  return <span className={`estado-asistencia ${estado}`}><span aria-hidden="true">{datos.icono} </span>{datos.texto}</span>;
}

export function ResumenAsistencia({ resumen }) {
  if (!resumen) return null;
  return (
    <ul className="resumen-asistencia" aria-label="Totales de asistencia">
      <li><strong>{resumen.attendancePct === null ? '—' : `${String(resumen.attendancePct).replace('.', ',')} %`}</strong> asistencia</li>
      <li><strong>{resumen.present}</strong> asistencias</li>
      <li><strong>{resumen.late}</strong> tardías</li>
      <li><strong>{resumen.absent}</strong> ausencias</li>
      <li><strong>{resumen.justified}</strong> justificadas{resumen.inReview ? ` (${resumen.inReview} en revisión)` : ''}</li>
      <li><strong>{resumen.rejected}</strong> rechazadas</li>
    </ul>
  );
}

// Detalle de cada clase con su estado, justificación, fechas y motivo del rechazo.
export function DetalleAsistencia({ registros, mostrarEstudiante = false, accion }) {
  if (!registros?.length) return <p className="tenue">Todavía no hay clases con lista pasada.</p>;
  return (
    <div className="tabla-desplazable">
      <table className="tabla tabla-asistencia">
        <thead>
          <tr>
            {mostrarEstudiante && <th scope="col">Estudiante</th>}
            <th scope="col">Clase</th><th scope="col">Estado</th><th scope="col">Justificación</th><th scope="col">Fechas</th>
            {accion && <th scope="col"><span className="solo-lector">Acciones</span></th>}
          </tr>
        </thead>
        <tbody>
          {registros.map((registro) => {
            const ultima = registro.justifications[0];
            return (
              <tr key={registro.id}>
                {mostrarEstudiante && <th scope="row">{nombreVisible(registro.studentName)}</th>}
                <td>{diaLegible(registro.classDate)}{registro.session ? <span className="tenue pequeno bloque">{registro.session.title}</span> : null}</td>
                <td>
                  <EstadoAsistencia estado={registro.effectiveStatus} />
                  {registro.status === 'late' && registro.lateMinutes ? <span className="tenue pequeno bloque">{registro.lateMinutes} min de atraso</span> : null}
                  {registro.effectiveStatus !== registro.status && registro.status !== 'present' && <span className="tenue pequeno bloque">Registrada como {ESTADO_ASISTENCIA[registro.status].texto.toLowerCase()}</span>}
                </td>
                <td>
                  {ultima ? (
                    <>
                      <span className={`estado-justificacion ${ultima.status}`}>{ESTADO_JUSTIFICACION[ultima.status]}</span>
                      {ultima.status === 'rejected' && ultima.rejectionReason && <span className="motivo-rechazo bloque">Motivo: {ultima.rejectionReason}</span>}
                    </>
                  ) : '—'}
                </td>
                <td className="pequeno">
                  <span className="bloque">Lista: {fechaHora(registro.updatedAt)}</span>
                  {ultima && <span className="bloque">Enviada: {fechaHora(ultima.submittedAt)}</span>}
                  {ultima?.reviewedAt && <span className="bloque">Revisada: {fechaHora(ultima.reviewedAt)}{ultima.reviewer ? ` por ${ultima.reviewer}` : ''}</span>}
                </td>
                {accion && <td>{accion(registro)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
