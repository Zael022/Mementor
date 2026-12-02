import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import { rutaInicial, useSesion } from '../context/SesionContext.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { EDAD_MINIMA, MAYORIA, edadEn } from '../utils/cuentaPublica.js';

// Parte J1: cuenta personal para aprender por cuenta propia, sin institución.
// La cuenta queda inactiva hasta confirmar el correo; de 13 a 17 años se pide además a una persona responsable.
export default function Registro() {
  const { usuario } = useSesion();
  const inicio = useRef(Date.now());
  const [formulario, setFormulario] = useState({ displayName: '', email: '', password: '', confirmacion: '', birthDate: '', guardianEmail: '', website: '' });
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [errorLocal, setErrorLocal] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  const reenvio = useEnvio();
  const [reenviado, setReenviado] = useState(false);

  if (usuario) return <Navigate to={rutaInicial(usuario.role)} replace />;

  const cambiar = (campo) => (valor) => setFormulario((previo) => ({ ...previo, [campo]: valor }));
  const edad = formulario.birthDate ? edadEn(formulario.birthDate) : null;
  const menorSinPermiso = edad !== null && edad < EDAD_MINIMA;
  const necesitaResponsable = edad !== null && edad >= EDAD_MINIMA && edad < MAYORIA;

  async function enviar(evento) {
    evento.preventDefault();
    setErrorLocal(null);
    if (formulario.password !== formulario.confirmacion) {
      setErrorLocal(new Error('Las contraseñas no coinciden.'));
      return;
    }
    const { displayName, email, password, birthDate, guardianEmail, website } = formulario;
    const respuesta = await ejecutar(() => api.post('/auth/register', {
      displayName, email, password, birthDate, website, guardianEmail: necesitaResponsable ? guardianEmail : '', acceptTerms: aceptaTerminos, acceptPrivacy: aceptaPrivacidad, startedAt: inicio.current,
    }));
    if (respuesta) setMensaje(respuesta.data.message);
  }

  async function reenviar() {
    const respuesta = await reenvio.ejecutar(() => api.post('/auth/register/resend', { email: formulario.email }));
    if (respuesta) setReenviado(true);
  }

  if (mensaje) {
    return (
      <Portada titulo="Revisa tu correo">
        <Aviso tipo="exito">{mensaje}</Aviso>
        <p>El enlace vence en 48 horas. Hasta confirmarlo no puedes iniciar sesión.</p>
        {necesitaResponsable && <p>También enviamos un correo a tu persona responsable: necesitas su autorización para matricularte en cursos.</p>}
        <MensajeError error={reenvio.error} />
        {reenviado
          ? <Aviso tipo="info">Si la cuenta está pendiente, enviamos un enlace nuevo.</Aviso>
          : <button type="button" className="boton secundario" onClick={reenviar} disabled={reenvio.enviando}>No me llegó: reenviar el enlace</button>}
        <p><Link className="enlace-tactil" to="/login">Volver a iniciar sesión</Link></p>
      </Portada>
    );
  }

  return (
    <Portada titulo="Crear cuenta personal">
      <form onSubmit={enviar} noValidate={false}>
        <p className="tenue pequeno">Para aprender por tu cuenta en cursos abiertos. Si estudias en una institución, usa la invitación que te envió.</p>
        <Campo etiqueta="Nombre para mostrar" valor={formulario.displayName} alCambiar={cambiar('displayName')} autoComplete="name" required minLength={2} maxLength={120} />
        <Campo etiqueta="Correo" tipo="email" valor={formulario.email} alCambiar={cambiar('email')} autoComplete="email" required />
        <Campo etiqueta="Contraseña" tipo="password" valor={formulario.password} alCambiar={cambiar('password')} autoComplete="new-password"
          ayuda="Mínimo 10 caracteres, con letras y números." required />
        <Campo etiqueta="Repite la contraseña" tipo="password" valor={formulario.confirmacion} alCambiar={cambiar('confirmacion')} autoComplete="new-password" required />
        <Campo etiqueta="Fecha de nacimiento" tipo="date" valor={formulario.birthDate} alCambiar={cambiar('birthDate')} autoComplete="bday" required
          ayuda="Solo se usa para saber si necesitas autorización de una persona responsable." />
        {menorSinPermiso && <Aviso tipo="error">Las cuentas personales son para mayores de {EDAD_MINIMA} años. Si estudias en una institución, pide tu invitación allí.</Aviso>}
        {necesitaResponsable && (
          <Campo etiqueta="Correo de tu persona responsable" tipo="email" valor={formulario.guardianEmail} alCambiar={cambiar('guardianEmail')} required
            ayuda="Le pediremos que autorice tu cuenta antes de que te matricules en un curso." />
        )}
        {/* Campo trampa contra bots: las personas no lo ven ni lo llenan. */}
        <div className="solo-lector" aria-hidden="true">
          <label htmlFor="registro-sitio">Sitio web</label>
          <input id="registro-sitio" tabIndex={-1} autoComplete="off" value={formulario.website} onChange={(evento) => cambiar('website')(evento.target.value)} />
        </div>
        <label className="casilla">
          <input type="checkbox" checked={aceptaTerminos} onChange={(evento) => setAceptaTerminos(evento.target.checked)} required />
          <span>Leí y acepto los <Link to="/terminos" target="_blank" rel="noopener">términos y condiciones</Link>.</span>
        </label>
        <label className="casilla">
          <input type="checkbox" checked={aceptaPrivacidad} onChange={(evento) => setAceptaPrivacidad(evento.target.checked)} required />
          <span>Leí y acepto la <Link to="/privacidad" target="_blank" rel="noopener">política de privacidad</Link>.</span>
        </label>
        <MensajeError error={errorLocal || error} />
        <button type="submit" className="boton" disabled={enviando || menorSinPermiso || !aceptaTerminos || !aceptaPrivacidad} aria-busy={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
        <p className="pequeno">¿Ya tienes cuenta? <Link className="enlace-tactil" to="/login">Inicia sesión</Link></p>
      </form>
    </Portada>
  );
}
