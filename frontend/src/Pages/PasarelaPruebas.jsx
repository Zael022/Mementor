import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CheckoutLiquido from '../Componentes/CheckoutLiquido.jsx';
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
  const [resultado, setResultado] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  useEffect(() => { document.title = 'Pasarela de pruebas'; }, []);

  async function pagar(evento) {
    evento.preventDefault();
    if (enviando || !sesion.datos?.testCards?.some((item) => item.number === tarjeta)) return;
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
            <CheckoutLiquido comercio={datos.merchant} concepto={datos.description}
              total={textoPrecio(datos.amount, datos.currency)} procesando={enviando}>
              {resultado?.result === 'rechazada' && <Aviso tipo="error">Pago rechazado: {resultado.reason}</Aviso>}
              {datos.status === 'paid' && <Aviso tipo="exito">Pago aprobado. La matrícula quedó activa.</Aviso>}
              {datos.status === 'refunded' && <Aviso>El pago se aprobó, pero el curso se llenó mientras tanto: se reembolsó completo.</Aviso>}
              {datos.status === 'expired' && <Aviso tipo="error">Esta sesión de pago venció. Vuelve a la página del curso para empezar otra.</Aviso>}
              {datos.status === 'failed' && !resultado && <Aviso tipo="error">Este intento fue rechazado.</Aviso>}
              {abierta && (
                <form onSubmit={pagar}>
                  <Campo etiqueta="Tarjeta de prueba" tipo="select" valor={tarjeta} alCambiar={setTarjeta} required
                    ayuda="Selecciona un resultado para simular el pago."
                    opciones={[{ valor: '', texto: 'Elige una tarjeta' }, ...(datos.testCards || []).map((item) => ({ valor: item.number, texto: item.result }))]} />
                  <MensajeError error={error} />
                  <button type="submit" className="boton" disabled={enviando || !tarjeta || Boolean(resultado)} aria-busy={enviando}>{enviando ? 'Procesando…' : `Pagar ${textoPrecio(datos.amount, datos.currency)}`}</button>
                </form>
              )}
              {!abierta && (
                <p className="acciones">
                  {['failed', 'expired'].includes(datos.status) && <Link className="boton" to={datos.returnPath}>Intentar de nuevo desde el curso</Link>}
                  {usuario?.role === 'learner' ? <Link className="boton secundario" to="/aprendiz/pagos">Volver a MENTOR</Link> : <span className="tenue">Ya puedes cerrar esta página.</span>}
                </p>
              )}
            </CheckoutLiquido>
          </>
        )}
      </main>
    </div>
  );
}
