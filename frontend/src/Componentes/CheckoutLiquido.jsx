import './CheckoutLiquido.css';

// Presenta la compra simulada con el importe de la sesión.
export default function CheckoutLiquido({ comercio, concepto, total, procesando, children }) {
  return (
    <section className="checkout-liquido" data-procesando={procesando || undefined} aria-label="Resumen de compra">
      <div className="checkout-liquido-tarjeta" aria-hidden="true">
        <span>MENTOR IA</span>
        <span className="checkout-liquido-chip" />
        <span>•••• •••• •••• ••••</span>
      </div>
      <div className="checkout-liquido-panel">
        <dl className="pasarela-detalle">
          <dt>Comercio</dt><dd>{comercio}</dd>
          <dt>Concepto</dt><dd>{concepto}</dd>
          <dt>Total</dt><dd className="precio-catalogo">{total}</dd>
        </dl>
        {children}
      </div>
    </section>
  );
}
