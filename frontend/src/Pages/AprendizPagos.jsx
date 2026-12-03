import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { ESTADOS_PAGO, ESTADOS_REEMBOLSO, textoPrecio } from '../utils/catalogo.js';
import { fechaHora } from '../utils/fechas.js';

// Parte J3: pagos de la persona, sus recibos y la solicitud de reembolso (la decide la administración).
export default function AprendizPagos() {
  const pagos = useDatos('/payments/mine');
  const [abierto, setAbierto] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function pedir(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.post(`/payments/${abierto}/refund-request`, { reason: motivo }))) {
      setMensaje('Enviamos tu solicitud. La administración del curso la revisará según su política de reembolso.');
      setAbierto(null); setMotivo(''); pagos.recargar();
    }
  }

  return (
    <>
      <h1>Mis pagos</h1>
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      {pagos.cargando && !pagos.datos && <Cargando />}
      <MensajeError error={pagos.error} />
      {pagos.datos?.length === 0 && <EstadoVacio ilustracion="libro" titulo="No tienes pagos" detalle="Cuando pagues un curso del catálogo, verás aquí su recibo." />}
      <ul className="lista-tarjetas">
        {pagos.datos?.map((pago) => (
          <li key={pago.id} className="tarjeta">
            <h2>{pago.course}</h2>
            <p className="tenue">{pago.institution} · {fechaHora(pago.createdAt)}{pago.testMode ? ' · modo de pruebas' : ''}</p>
            <p><strong>{textoPrecio(pago.amount, pago.currency)}</strong> · {ESTADOS_PAGO[pago.status]}{pago.paidByGuardian ? ' · lo paga tu persona responsable' : ''}</p>
            {pago.failureReason && <p className="tenue pequeno">{pago.failureReason}</p>}
            {pago.refundReason && pago.status === 'refunded' && <p className="tenue pequeno">Reembolso: {pago.refundReason}</p>}
            {pago.refundRequest && <p className="pequeno">Solicitud de reembolso: {ESTADOS_REEMBOLSO[pago.refundRequest.status]}{pago.refundRequest.decisionNote ? ` · ${pago.refundRequest.decisionNote}` : ''}</p>}
            <p className="acciones">
              {pago.receiptNumber && <Link className="boton secundario" to={`/aprendiz/pagos/${pago.id}/recibo`}>Ver recibo</Link>}
              {pago.status === 'paid' && <Link className="boton secundario" to={`/aprendiz/cursos/${pago.courseId}`}>Ir al curso</Link>}
              {pago.status === 'paid' && pago.refundRequest?.status !== 'pending' && abierto !== pago.id && (
                <button type="button" className="boton secundario" onClick={() => { setAbierto(pago.id); setMensaje(''); }}>Pedir reembolso</button>
              )}
            </p>
            {abierto === pago.id && (
              <form onSubmit={pedir}>
                <Campo etiqueta="¿Por qué pides el reembolso?" tipo="textarea" valor={motivo} alCambiar={setMotivo} filas={3} minLength={10} maxLength={1000} required
                  ayuda="Si se aprueba, sales del curso y conservas tu historial." />
                <MensajeError error={error} />
                <div className="acciones">
                  <button type="submit" className="boton" disabled={enviando}>Enviar solicitud</button>
                  <button type="button" className="boton secundario" onClick={() => setAbierto(null)}>Cancelar</button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
