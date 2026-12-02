import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

// Baja de una categoría de avisos por correo con el enlace del propio correo (Parte F).
// Se pide un clic en lugar de aplicarla al cargar, porque algunos filtros de correo abren los enlaces solos.
export default function BajaAvisos() {
  const [parametros] = useSearchParams();
  const token = parametros.get('token') || '';
  const { usuario } = useSesion();
  const [categoria, setCategoria] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function confirmar() {
    const respuesta = await ejecutar(() => api.post('/notifications/unsubscribe', { token }));
    if (respuesta) setCategoria(respuesta.data.categoryName);
  }

  return (
    <Portada titulo="Avisos por correo">
      {categoria ? (
        <>
          <Aviso tipo="exito">Listo. Ya no recibirás correos de «{categoria}». Puedes volver a activarlos en Configuración.</Aviso>
          <Link className="boton" to={usuario ? '/configuracion#avisos' : '/login'}>{usuario ? 'Ir a Configuración' : 'Iniciar sesión'}</Link>
        </>
      ) : (
        <>
          {token
            ? <p>¿Quieres dejar de recibir esta categoría de avisos? Los demás avisos siguen igual.</p>
            : <Aviso tipo="error">El enlace no incluye un token. Cambia tus avisos desde Configuración.</Aviso>}
          <MensajeError error={error} />
          <button type="button" className="boton" onClick={confirmar} disabled={enviando || !token} aria-busy={enviando}>
            {enviando ? 'Guardando…' : 'Dejar de recibir estos avisos'}
          </button>
        </>
      )}
    </Portada>
  );
}
