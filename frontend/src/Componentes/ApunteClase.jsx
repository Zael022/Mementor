import { useEffect, useState } from 'react';
import Campo from './Campo.jsx';
import { anunciar } from './Anunciador.jsx';
import { Cargando, MensajeError } from './Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';
import { fechaHora } from '../utils/fechas.js';

// Fase 6 (15): apunte privado de una clase. Solo lo ve quien lo escribe; también aparece en «Mi espacio».
export default function ApunteClase({ sesionId, alCambiar, filas = 6 }) {
  const apunte = useDatos(`/sessions/${sesionId}/my-note`);
  const [texto, setTexto] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  useEffect(() => { setTexto(apunte.datos?.body ?? ''); }, [apunte.datos]);
  if (apunte.cargando && !apunte.datos) return <Cargando texto="Cargando tu apunte…" />;
  if (apunte.error) return <MensajeError error={apunte.error} />;
  const guardado = apunte.datos?.body ?? '';
  const cambiado = texto.trim() !== guardado.trim();

  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.put(`/sessions/${sesionId}/my-note`, { body: texto.trim() }))) {
      anunciar('Apunte guardado.');
      apunte.recargar();
      alCambiar?.();
    }
  }
  async function borrar() {
    if (!await confirmarAccion('¿Borrar tu apunte de esta clase?')) return;
    if (await ejecutar(() => api.delete(`/sessions/${sesionId}/my-note`))) {
      anunciar('Apunte borrado.');
      setTexto('');
      apunte.recargar();
      alCambiar?.();
    }
  }

  return (
    <form className="apunte-clase" onSubmit={guardar}>
      <Campo etiqueta="Mis apuntes de la clase" tipo="textarea" filas={filas} valor={texto} alCambiar={setTexto} maxLength={20000}
        ayuda="Privado: solo tú lo ves, ni el docente ni la administración." />
      {apunte.datos?.updatedAt && <p className="tenue pequeno">Guardado el {fechaHora(apunte.datos.updatedAt)}{cambiado ? ' · tienes cambios sin guardar' : ''}.</p>}
      <MensajeError error={error} />
      <div className="acciones">
        <button type="submit" className="boton" disabled={enviando || !texto.trim() || !cambiado}>Guardar apunte</button>
        {apunte.datos && <button type="button" className="enlace-boton peligro" disabled={enviando} onClick={borrar}>Borrar apunte</button>}
      </div>
    </form>
  );
}
