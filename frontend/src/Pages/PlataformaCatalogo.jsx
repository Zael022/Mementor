import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { ESTADOS_FICHA, textoPrecio } from '../utils/catalogo.js';

// Parte J2: la plataforma modera el catálogo. Solo ve las fichas, nunca los datos académicos de los cursos.
export default function PlataformaCatalogo() {
  const fichas = useDatos('/platform/catalog-listings');
  const [motivos, setMotivos] = useState({});
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function moderar(ficha, action) {
    setMensaje('');
    const cuerpo = action === 'hide' ? { action, reason: motivos[ficha.id] || '' } : { action };
    if (await ejecutar(() => api.post(`/platform/catalog-listings/${ficha.id}/moderate`, cuerpo))) {
      setMensaje(action === 'hide' ? `Se ocultó «${ficha.title}».` : `«${ficha.title}» volvió al catálogo.`);
      fichas.recargar();
    }
  }

  return (
    <>
      <h1>Moderación del catálogo</h1>
      <p className="tenue">Oculta una ficha engañosa o inapropiada. La institución verá el motivo y la acción queda en la bitácora.</p>
      <MensajeError error={error || fichas.error} />
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}
      {fichas.cargando && !fichas.datos && <Cargando />}
      {fichas.datos?.length === 0 && <EstadoVacio ilustracion="libro" titulo="No hay cursos publicados" detalle="Cuando una institución publique un curso, aparecerá aquí." />}
      <ul className="lista-tarjetas">
        {fichas.datos?.map((ficha) => (
          <li key={ficha.id} className="tarjeta">
            <h2>{ficha.status === 'published' ? <Link to={`/catalogo/${ficha.id}`}>{ficha.title}</Link> : ficha.title}</h2>
            <p className="tenue">{ficha.institution} · {ESTADOS_FICHA[ficha.status]} · {textoPrecio(ficha.priceAmount, ficha.currency)}</p>
            <p>{ficha.summary}</p>
            {ficha.status === 'published' ? (
              <>
                <Campo etiqueta={`Motivo para ocultar «${ficha.title}»`} valor={motivos[ficha.id] || ''} alCambiar={(valor) => setMotivos((previo) => ({ ...previo, [ficha.id]: valor }))} maxLength={500} />
                <button type="button" className="boton secundario" disabled={enviando || !motivos[ficha.id]?.trim()} onClick={() => moderar(ficha, 'hide')}>Ocultar</button>
              </>
            ) : (
              <>
                <p><strong>Motivo:</strong> {ficha.hiddenReason}</p>
                <button type="button" className="boton secundario" disabled={enviando} onClick={() => moderar(ficha, 'restore')}>Volver a mostrar</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
