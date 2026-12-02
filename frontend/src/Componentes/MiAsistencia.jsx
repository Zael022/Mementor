import { useState } from 'react';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { DetalleAsistencia, ResumenAsistencia, diaLegible, rutaComprobante } from './AsistenciaComun.jsx';
import Campo from './Campo.jsx';
import { Aviso, Cargando, MensajeError } from './Estados.jsx';

// Formulario para justificar una ausencia o tardía con comprobante (PDF o imagen).
function Justificar({ registro, alEnviar, alCancelar }) {
  const [motivo, setMotivo] = useState('');
  const [archivo, setArchivo] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();

  async function enviar(evento) {
    evento.preventDefault();
    const datos = new FormData();
    datos.append('reason', motivo);
    if (archivo) datos.append('file', archivo);
    if (await ejecutar(() => api.upload(`/attendance/${registro.id}/justifications`, datos))) alEnviar();
  }

  return (
    <form className="tarjeta justificar" onSubmit={enviar} aria-label={`Justificar la clase del ${diaLegible(registro.classDate)}`}>
      <h3>Justificar la clase del {diaLegible(registro.classDate)}</h3>
      <p className="tenue pequeno">Apenas la envíes, deja de contar como {registro.status === 'late' ? 'tardía' : 'ausencia'} mientras tu docente la revisa. Plazo: hasta el {diaLegible(registro.justificationDeadline)}.</p>
      <Campo etiqueta="Motivo" tipo="textarea" filas={3} valor={motivo} alCambiar={setMotivo} required minLength={5} maxLength={500} />
      <div className="campo">
        <label htmlFor={`comprobante-${registro.id}`}>Comprobante (PDF, PNG o JPG, hasta 5 MB)</label>
        <input id={`comprobante-${registro.id}`} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" required
          onChange={(evento) => setArchivo(evento.target.files?.[0] || null)} />
        <small className="tenue">Lo ven solo tú y tu docente. Si trae datos de salud, se borra automáticamente un tiempo después de revisarse.</small>
      </div>
      <div className="fila-formulario">
        <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Enviando…' : 'Enviar justificación'}</button>
        <button type="button" className="boton secundario" onClick={alCancelar}>Cancelar</button>
      </div>
      <MensajeError error={error} />
    </form>
  );
}

// «Mi asistencia»: cada clase con su estado, fechas y justificación, y el botón para justificar.
export default function MiAsistencia({ cursoId }) {
  const asistencia = useDatos(`/courses/${cursoId}/attendance`);
  const [abierta, setAbierta] = useState(null);
  const [enviada, setEnviada] = useState(false);

  if (asistencia.cargando && !asistencia.datos) return <Cargando texto="Cargando tu asistencia…" forma="lista" />;
  if (asistencia.error) return <MensajeError error={asistencia.error} />;
  const { records: registros, summary: resumen } = asistencia.datos;
  const elegido = registros.find((item) => item.id === abierta);

  return (
    <section className="mi-asistencia" aria-labelledby="titulo-mi-asistencia">
      <h2 id="titulo-mi-asistencia">Mi asistencia</h2>
      <p className="tenue">Así quedó registrada tu asistencia en cada clase. Una justificación en revisión o aceptada no cuenta como ausencia ni tardía.</p>
      {registros.length > 0 && <ResumenAsistencia resumen={resumen} />}
      {enviada && <Aviso tipo="exito">Justificación enviada. Ya no cuenta mientras tu docente la revisa.</Aviso>}
      {elegido && (
        <Justificar registro={elegido} alCancelar={() => setAbierta(null)}
          alEnviar={() => { setAbierta(null); setEnviada(true); asistencia.recargar(); }} />
      )}
      <DetalleAsistencia registros={registros} accion={(registro) => {
        const ultima = registro.justifications[0];
        return (
          <div className="acciones-asistencia">
            {registro.canJustify && <button type="button" className="boton secundario" onClick={() => { setEnviada(false); setAbierta(registro.id); }}>{ultima ? 'Enviar otro comprobante' : 'Justificar'}</button>}
            {!registro.canJustify && registro.status !== 'present' && !ultima && <span className="tenue pequeno">Plazo vencido ({diaLegible(registro.justificationDeadline)})</span>}
            {ultima?.hasFile && <a href={rutaComprobante(ultima.id)} target="_blank" rel="noopener noreferrer">Ver comprobante</a>}
          </div>
        );
      }} />
    </section>
  );
}
