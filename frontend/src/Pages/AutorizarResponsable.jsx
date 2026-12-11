import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { nombreVisible } from '../utils/nombres.js';

// Parte J1: la persona responsable de alguien de 13 a 17 años autoriza su cuenta personal.
// No necesita cuenta propia: basta el enlace de un solo uso que recibió por correo.
export default function AutorizarResponsable() {
  const [parametros] = useSearchParams();
  const token = parametros.get('token') || '';
  const [nombre, setNombre] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function autorizar() {
    const respuesta = await ejecutar(() => api.post('/auth/guardian/approve', { token }));
    if (respuesta) setNombre(nombreVisible(respuesta.data.displayName));
  }

  return (
    <Portada titulo="Autorizar cuenta">
      {nombre ? (
        <Aviso tipo="exito">Gracias. La cuenta de {nombre} quedó autorizada y ya puede matricularse en cursos abiertos.</Aviso>
      ) : (
        <>
          {token ? (
            <>
              <p>Una persona menor de edad te indicó como responsable al crear su cuenta personal en MENTOR IA, una plataforma para aprender con cursos y un tutor con inteligencia artificial.</p>
              <p>Al autorizar confirmas que conoces la cuenta y que aceptas la <Link to="/privacidad" target="_blank" rel="noopener">política de privacidad</Link> en su nombre. Puedes pedir que se elimine en cualquier momento escribiendo a la plataforma.</p>
            </>
          ) : <Aviso tipo="error">El enlace no incluye un token. Ábrelo de nuevo desde el correo que recibiste.</Aviso>}
          <MensajeError error={error} />
          <button type="button" className="boton" onClick={autorizar} disabled={enviando || !token} aria-busy={enviando}>
            {enviando ? 'Autorizando…' : 'Autorizar la cuenta'}
          </button>
          <p className="tenue pequeno">Si no reconoces esta solicitud, ignora el correo: la cuenta no podrá matricularse.</p>
        </>
      )}
    </Portada>
  );
}
