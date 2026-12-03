import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { textoPrecio } from '../utils/catalogo.js';

// Parte J3: página de la pasarela de pruebas. Se ve aparte de MENTOR, como la de un proveedor de pagos.
// No cobra dinero y solo acepta tarjetas de prueba; el número no se guarda.
export default function PasarelaPruebas() {
  const { referencia } = useParams();
  const { usuario } = useSesion();
  const sesion = useDatos(`/test-gateway/sessions/${referencia}`);
  const [tarjeta, setTarjeta] = useState('');
  const [vence, setVence] = useState('');
  const [cvc, setCvc] = useState('');
  const [resultado, setResultado] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  useEffect(() => { document.title = 'Pasarela de pruebas'; }, []);

  async function pagar(evento) {
    evento.preventDefault();
    setResultado(null);
    const respuesta = await ejecutar(() => api.post(`/test-gateway/sessions/${referencia}/pay`, { cardNumber: tarjeta }));
    if (respuesta) { setResultado(respuesta.data); sesion.recargar(); }
  }

  const datos = sesion.datos;
  const abierta = datos?.status === 'pending';
  return (
    <div className="pasarela">
      <p className="pasarela-banda" role="note">MODO DE PRUEBAS: no se cobra dinero</p>
      <main id="contenido" className="pasarela-caja">
        <h1>Pasarela de pruebas</h1>
        {sesion.cargando && !datos && <Cargando />}
        <MensajeError error={sesion.error} />
        {datos && (
          <>
            <dl className="pasarela-detalle">
              <dt>Comercio</dt><dd>{datos.merchant}</dd>
              <dt>Concepto</dt><dd>{datos.description}</dd>
              <dt>Total</dt><dd className="precio-catalogo">{textoPrecio(datos.amount, datos.currency)}</dd>
            </dl>
            {resultado?.result === 'rechazada' && <Aviso tipo="error">Pago rechazado: {resultado.reason}</Aviso>}
            {datos.status === 'paid' && <Aviso tipo="exito">Pago aprobado. La matrícula quedó activa.</Aviso>}
            {datos.status === 'refunded' && <Aviso>El pago se aprobó, pero el curso se llenó mientras tanto: se reembolsó completo.</Aviso>}
            {datos.status === 'expired' && <Aviso tipo="error">Esta sesión de pago venció. Vuelve a la página del curso para empezar otra.</Aviso>}
            {datos.status === 'failed' && !resultado && <Aviso tipo="error">Este intento fue rechazado.</Aviso>}
            {abierta && (
              <form onSubmit={pagar}>
                <Campo etiqueta="Número de tarjeta" valor={tarjeta} alCambiar={setTarjeta} inputMode="numeric" autoComplete="off" required placeholder="4242 4242 4242 4242" />
                <div className="fila-campos">
                  <Campo etiqueta="Vence (MM/AA)" valor={vence} alCambiar={setVence} autoComplete="off" placeholder="12/30" />
                  <Campo etiqueta="CVC" valor={cvc} alCambiar={setCvc} autoComplete="off" inputMode="numeric" placeholder="123" />
                </div>
                <MensajeError error={error} />
                <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Procesando…' : `Pagar ${textoPrecio(datos.amount, datos.currency)}`}</button>
                <details className="pasarela-tarjetas">
                  <summary>Tarjetas de prueba</summary>
                  <ul>{datos.testCards.map((item) => <li key={item.number}><code>{item.number}</code>: {item.result}</li>)}</ul>
                  <p className="tenue pequeno">Cualquier fecha futura y cualquier CVC. Solo se envía el número, y no se guarda.</p>
                </details>
              </form>
            )}
            {!abierta && (
              <p className="acciones">
                {['failed', 'expired'].includes(datos.status) && <Link className="boton" to={datos.returnPath}>Intentar de nuevo desde el curso</Link>}
                {usuario?.role === 'learner' ? <Link className="boton secundario" to="/aprendiz/pagos">Volver a MENTOR</Link> : <span className="tenue">Ya puedes cerrar esta página.</span>}
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
