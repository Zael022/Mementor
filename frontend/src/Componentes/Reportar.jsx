import { useState } from 'react';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { CATEGORIAS_ALERTA } from '../utils/comunidad.js';
import Campo from './Campo.jsx';
import { MensajeError } from './Estados.jsx';

// Botón «Reportar» (o «Ocultar» para moderación) con motivo. Lo revisa la dirección; la bandeja no muestra el contenido.
export default function Reportar({ ruta, etiqueta = 'Reportar', confirmar = 'Enviar reporte', alTerminar }) {
  const [abierto, setAbierto] = useState(false);
  const [categoria, setCategoria] = useState('harassment');
  const [motivo, setMotivo] = useState('');
  const [listo, setListo] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();

  async function enviar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.post(ruta, { category: categoria, reason: motivo || undefined }))) {
      setListo(true);
      setAbierto(false);
      alTerminar?.();
    }
  }

  if (listo) return <span className="tenue pequeno" role="status">Enviado a revisión. Gracias.</span>;
  if (!abierto) return <button type="button" className="boton-texto" onClick={() => setAbierto(true)}>{etiqueta}</button>;
  return (
    <form className="formulario reportar" onSubmit={enviar}>
      <Campo etiqueta="Motivo" tipo="select" valor={categoria} alCambiar={setCategoria} opciones={CATEGORIAS_ALERTA.map(([valor, texto]) => ({ valor, texto }))} />
      <Campo etiqueta="Detalle (opcional)" tipo="textarea" filas={2} valor={motivo} alCambiar={setMotivo} maxLength={500} />
      <p className="tenue pequeno">Si alguien está en peligro inmediato, llama al 9-1-1.</p>
      <div className="acciones">
        <button type="submit" className="boton" disabled={enviando}>{confirmar}</button>
        <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
      <MensajeError error={error} />
    </form>
  );
}
