import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { ESTADOS_PAGO, ESTADOS_REEMBOLSO, textoPrecio } from '../utils/catalogo.js';
import { fechaHora } from '../utils/fechas.js';

// Parte J3: ventas de los cursos del catálogo y solicitudes de reembolso de la institución.
export default function AdminVentas() {
  const [estado, setEstado] = useState('');
  const ventas = useDatos(`/institution/sales${estado ? `?status=${estado}` : ''}`);
  const [notas, setNotas] = useState({});
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function decidir(solicitud, decision) {
    setMensaje('');
    const nota = notas[solicitud.id]?.trim();
    if (await ejecutar(() => api.post(`/refund-requests/${solicitud.id}/decide`, { decision, ...(nota ? { note: nota } : {}) }))) {
      setMensaje(decision === 'approve' ? 'Reembolso aprobado: la persona salió del curso.' : 'Solicitud rechazada.');
      ventas.recargar();
    }
  }

  const datos = ventas.datos;
  const pendientes = datos?.payments.filter((pago) => pago.refundRequest?.status === 'pending') ?? [];
  return (
    <>
      <h1>Ventas del catálogo</h1>
      {datos?.testMode && <Aviso>Modo de pruebas: los pagos son simulados y no se cobra dinero.</Aviso>}
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      <MensajeError error={error || ventas.error} />
      {ventas.cargando && !datos && <Cargando />}
      {datos && (
        <>
          <section className="tarjeta">
            <h2>Totales</h2>
            {Object.keys(datos.totals).length === 0 ? <p className="tenue">Todavía no hay ventas.</p> : (
              <ul>
                {Object.entries(datos.totals).map(([moneda, total]) => (
                  <li key={moneda}>{moneda}: cobrado {textoPrecio(total.paid + total.refunded, moneda)} ({total.paidCount + total.refundedCount}), reembolsado {textoPrecio(total.refunded, moneda)} ({total.refundedCount}), neto {textoPrecio(total.paid, moneda)}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="tarjeta">
            <h2>Solicitudes de reembolso</h2>
            {pendientes.length === 0 ? <p className="tenue">No hay solicitudes pendientes.</p> : pendientes.map((pago) => (
              <article key={pago.id} className="solicitud-reembolso">
                <h3>{pago.buyer} · {pago.course}</h3>
                <p className="tenue">{textoPrecio(pago.amount, pago.currency)} · pagado {fechaHora(pago.paidAt)}</p>
                <p><strong>Motivo:</strong> {pago.refundRequest.reason}</p>
                <Campo etiqueta={`Nota para ${pago.buyer} (obligatoria si rechazas)`} valor={notas[pago.refundRequest.id] || ''} maxLength={500}
                  alCambiar={(valor) => setNotas((previo) => ({ ...previo, [pago.refundRequest.id]: valor }))} />
                <div className="acciones">
                  <button type="button" className="boton" disabled={enviando} onClick={() => decidir(pago.refundRequest, 'approve')}>Aprobar reembolso</button>
                  <button type="button" className="boton secundario" disabled={enviando} onClick={() => decidir(pago.refundRequest, 'reject')}>Rechazar</button>
                </div>
              </article>
            ))}
          </section>

          <h2>Pagos</h2>
          <Campo etiqueta="Estado" tipo="select" valor={estado} alCambiar={setEstado}
            opciones={[{ valor: '', texto: 'Todos' }, ...Object.entries(ESTADOS_PAGO).map(([valor, texto]) => ({ valor, texto }))]} />
          {datos.payments.length === 0 ? <EstadoVacio ilustracion="libro" titulo="No hay pagos" detalle="Aparecerán cuando alguien pague un curso del catálogo." /> : (
            <table className="tabla">
              <thead><tr><th scope="col">Fecha</th><th scope="col">Persona</th><th scope="col">Curso</th><th scope="col">Monto</th><th scope="col">Estado</th><th scope="col">Recibo</th></tr></thead>
              <tbody>
                {datos.payments.map((pago) => (
                  <tr key={pago.id}>
                    <td>{fechaHora(pago.createdAt)}</td><td>{pago.buyer}</td><td>{pago.course}</td><td>{textoPrecio(pago.amount, pago.currency)}</td>
                    <td>{ESTADOS_PAGO[pago.status]}{pago.refundRequest ? ` · reembolso ${ESTADOS_REEMBOLSO[pago.refundRequest.status].toLowerCase()}` : ''}</td>
                    <td>{pago.receiptNumber || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}
