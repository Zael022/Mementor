import { Link, useParams } from 'react-router-dom';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { ESTADOS_PAGO, textoPrecio } from '../utils/catalogo.js';
import { fechaHora } from '../utils/fechas.js';

// Parte J3: recibo dentro de MENTOR. No es una factura electrónica.
export default function ReciboPago() {
  const { id } = useParams();
  const recibo = useDatos(`/payments/${id}/receipt`);
  if (recibo.cargando && !recibo.datos) return <Cargando />;
  if (recibo.error) return <MensajeError error={recibo.error} />;
  const datos = recibo.datos;
  return (
    <>
      <Link to="/aprendiz/pagos" className="volver no-imprimir">← Mis pagos</Link>
      <article className="tarjeta recibo">
        <h1>Recibo {datos.receiptNumber}</h1>
        {datos.testMode && <p className="pasarela-banda">MODO DE PRUEBAS: no se cobró dinero</p>}
        <dl className="pasarela-detalle">
          <dt>Institución</dt><dd>{datos.institution}</dd>
          <dt>Curso</dt><dd>{datos.course}</dd>
          <dt>Persona matriculada</dt><dd>{datos.buyer}</dd>
          {datos.payerEmail && <><dt>Pagó</dt><dd>{datos.payerEmail}</dd></>}
          <dt>Monto</dt><dd>{textoPrecio(datos.amount, datos.currency)}</dd>
          <dt>Fecha de pago</dt><dd>{fechaHora(datos.paidAt)}</dd>
          <dt>Estado</dt><dd>{ESTADOS_PAGO[datos.status]}{datos.refundedAt ? ` el ${fechaHora(datos.refundedAt)}` : ''}</dd>
        </dl>
        <p className="tenue pequeno">Este recibo no es una factura electrónica. La factura la emite la institución.</p>
        <button type="button" className="boton secundario no-imprimir" onClick={() => window.print()}>Imprimir o guardar en PDF</button>
      </article>
    </>
  );
}
