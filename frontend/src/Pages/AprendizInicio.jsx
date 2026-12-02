import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Parte J1: página principal de quien aprende por cuenta propia.
// Todavía no hay catálogo público: se muestra un estado vacío real, sin cursos de ejemplo.
export default function AprendizInicio() {
  const { usuario } = useSesion();
  const pendiente = usuario.account?.guardianStatus === 'pending';
  const [correoResponsable, setCorreoResponsable] = useState('');
  const [reenviado, setReenviado] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();

  async function reenviar(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post('/auth/guardian/resend', { guardianEmail: correoResponsable }));
    if (respuesta) setReenviado(true);
  }

  return (
    <>
      <h1>Hola, {usuario.displayName}</h1>
      {pendiente && (
        <section className="tarjeta" aria-labelledby="titulo-responsable">
          <h2 id="titulo-responsable">Falta la autorización de tu persona responsable</h2>
          <p>Le enviamos un correo para que autorice tu cuenta. Hasta entonces puedes entrar, pero no matricularte en cursos.</p>
          {reenviado ? <Aviso tipo="exito">Enviamos un enlace nuevo a {correoResponsable}.</Aviso> : (
            <form onSubmit={reenviar}>
              <Campo etiqueta="Correo de tu persona responsable" tipo="email" valor={correoResponsable} alCambiar={setCorreoResponsable} required
                ayuda="Puedes corregirlo si lo escribiste mal." />
              <MensajeError error={error} />
              <button type="submit" className="boton secundario" disabled={enviando} aria-busy={enviando}>{enviando ? 'Enviando…' : 'Reenviar la solicitud'}</button>
            </form>
          )}
        </section>
      )}
      <EstadoVacio titulo="Aún no hay cursos abiertos" ilustracion="libro"
        detalle="Cuando las instituciones publiquen cursos para el público, aparecerán aquí para que te inscribas." />
    </>
  );
}
