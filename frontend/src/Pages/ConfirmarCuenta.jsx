import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Parte J1: activa la cuenta personal con el enlace del correo.
// Se pide un clic en lugar de confirmar al cargar, porque algunos filtros de correo abren los enlaces solos.
export default function ConfirmarCuenta() {
  const [parametros] = useSearchParams();
  const token = parametros.get('token') || '';
  const [resultado, setResultado] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();

  async function confirmar() {
    const respuesta = await ejecutar(() => api.post('/auth/register/verify', { token }));
    if (respuesta) setResultado(respuesta.data);
  }

  return (
    <Portada titulo="Confirmar cuenta">
      {resultado ? (
        <>
          <Aviso tipo="exito">Tu cuenta quedó activa. Ya puedes iniciar sesión.</Aviso>
          {resultado.guardianPending && <p>Mientras tu persona responsable no autorice la cuenta, podrás entrar y mirar, pero no matricularte en cursos.</p>}
          <Link className="boton" to="/login">Iniciar sesión</Link>
        </>
      ) : (
        <>
          {token
            ? <p>Confirma que este correo es tuyo para activar tu cuenta personal en MENTOR IA.</p>
            : <Aviso tipo="error">El enlace no incluye un token. Ábrelo de nuevo desde el correo que te enviamos.</Aviso>}
          <MensajeError error={error} />
          <button type="button" className="boton" onClick={confirmar} disabled={enviando || !token} aria-busy={enviando}>
            {enviando ? 'Confirmando…' : 'Confirmar mi cuenta'}
          </button>
          <p className="pequeno"><Link className="enlace-tactil" to="/registro">¿El enlace venció? Pide uno nuevo</Link></p>
        </>
      )}
    </Portada>
  );
}
