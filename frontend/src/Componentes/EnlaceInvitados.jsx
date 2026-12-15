import { useEffect, useState } from 'react';
import { anunciar } from './Anunciador.jsx';
import { MensajeError } from './Estados.jsx';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

// Enlace para que personas sin cuenta entren a la clase como invitadas (solo ven, escuchan y escriben en el chat).
export default function EnlaceInvitados({ sesionId, alCambiar }) {
  const [enlace, setEnlace] = useState(null);
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vivo = true;
    api.get(`/sessions/${sesionId}/guest-link`).then((respuesta) => vivo && setEnlace(respuesta.data)).catch((fallo) => vivo && setError(fallo));
    return () => { vivo = false; };
  }, [sesionId]);

  async function ejecutar(llamada, mensaje) {
    setOcupado(true);
    setError(null);
    try {
      const respuesta = await llamada();
      if (respuesta) { setEnlace(respuesta.data); anunciar(mensaje); alCambiar?.(); }
    } catch (fallo) {
      setError(fallo);
    } finally {
      setOcupado(false);
    }
  }

  const url = enlace?.token ? `${window.location.origin}/invitado/${enlace.token}` : '';
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      anunciar('Enlace copiado.');
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError(new Error('El navegador no dejó copiar. Selecciona el enlace y cópialo a mano.'));
    }
  }

  return (
    <div className="tarjeta enlace-invitados-panel">
      <p className="tenue pequeno">Quien tenga el enlace entra con su nombre como <strong>Invitado</strong>: ve, escucha y escribe en el chat. No usa micrófono, cámara ni pantalla, y no ve nada más del curso. Funciona desde 15 min antes hasta que termina la clase.</p>
      {enlace && !enlace.enabled && (
        <button type="button" className="boton" disabled={ocupado} onClick={() => ejecutar(() => api.post(`/sessions/${sesionId}/guest-link`), 'Enlace de invitados creado.')}>Crear enlace</button>
      )}
      {enlace?.enabled && (
        <div className="enlace-invitados">
          <label className="solo-lector" htmlFor={`enlace-${sesionId}`}>Enlace para invitados</label>
          <input id={`enlace-${sesionId}`} readOnly value={url} onFocus={(evento) => evento.target.select()} />
          <button type="button" className="boton" onClick={copiar}>{copiado ? '¡Copiado!' : 'Copiar enlace'}</button>
          <button type="button" className="boton secundario" disabled={ocupado}
            onClick={async () => { if (await confirmarAccion('¿Renovar el enlace? El anterior dejará de servir para entrar.')) ejecutar(() => api.post(`/sessions/${sesionId}/guest-link`), 'Enlace renovado.'); }}>Renovar</button>
          <button type="button" className="boton peligro" disabled={ocupado}
            onClick={() => ejecutar(() => api.delete(`/sessions/${sesionId}/guest-link`, { pregunta: '¿Desactivar el enlace? Nadie más podrá entrar y los invitados ya no podrán escribir.' }), 'Enlace desactivado.')}>Desactivar</button>
        </div>
      )}
      <MensajeError error={error} />
    </div>
  );
}
