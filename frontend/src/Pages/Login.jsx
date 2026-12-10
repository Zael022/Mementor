import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import AccesoRapido from '../Componentes/AccesoRapido.jsx';
import Campo from '../Componentes/Campo.jsx';
import Icono from '../Componentes/Iconos.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import ParticulasContrasena from '../Componentes/ParticulasContrasena.jsx';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { rutaInicial, useSesion } from '../context/SesionContext.jsx';
import { useEnvio } from '../hooks/useEnvio.js';

// Permite iniciar sesión con correo y contraseña.
export default function Login() {
  const { usuario, iniciarSesion, entrarComoPrueba, vencida } = useSesion();
  const navegar = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();
  const formulario = useRef(null);
  const particulas = useRef(null);

  // Credenciales incorrectas (respuesta real 401, no un error de red): se borra la contraseña y sus puntos caen.
  // Solo se usa cuántos caracteres tenía; el valor no se guarda en ninguna parte.
  function alRechazar(cantidad) {
    setPassword('');
    const campo = formulario.current?.querySelector('input[autocomplete="current-password"]');
    if (!prefiereMenosMovimiento()) {
      // Sin obstáculos: los puntos caen hasta el fondo del formulario, se acumulan ahí y se disipan.
      particulas.current?.lanzar({ campo, cantidad });
    }
    campo?.focus();
  }

  if (usuario) return <Navigate to={rutaInicial(usuario.role)} replace />;

  async function enviar(evento) {
    evento.preventDefault();
    const cantidad = password.length;
    const sesion = await ejecutar(async () => {
      try {
        return await iniciarSesion(email, password);
      } catch (fallo) {
        if (fallo?.status === 401 && fallo?.code === 'UNAUTHENTICATED') alRechazar(cantidad);
        throw fallo;
      }
    });
    if (sesion) navegar(rutaInicial(sesion.role));
  }

  async function entrarRapido(rol) {
    const sesion = await ejecutar(() => entrarComoPrueba(rol));
    if (sesion) navegar(rutaInicial(sesion.role));
  }

  return (
    <Portada titulo="Iniciar sesión">
      <form onSubmit={enviar} ref={formulario} className="formulario-acceso">
        <ParticulasContrasena ref={particulas} contenedor={formulario} />
        {vencida && <Aviso tipo="error">Tu sesión venció. Vuelve a ingresar para continuar.</Aviso>}
        <Campo etiqueta="Correo" tipo="email" valor={email} alCambiar={setEmail} autoComplete="username" required />
        <Campo etiqueta="Contraseña" tipo={mostrarPassword ? 'text' : 'password'} valor={password} alCambiar={setPassword} autoComplete="current-password" required
          accesorio={<button type="button" className="campo-accesorio" aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={mostrarPassword} onClick={() => setMostrarPassword((visible) => !visible)}><Icono nombre={mostrarPassword ? 'ojoCerrado' : 'ojo'} /></button>} />
        <MensajeError error={error} />
        <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
        <p className="pequeno"><Link className="enlace-tactil" to="/recuperar">¿Olvidaste tu contraseña?</Link></p>
        <p className="pequeno">¿Aprendes por tu cuenta? <Link className="enlace-tactil" to="/registro">Crea una cuenta personal</Link></p>
        <p className="tenue pequeno">Las cuentas de estudiantes y docentes de una institución se crean por invitación de su administración.</p>
      </form>
      <AccesoRapido alEntrar={entrarRapido} deshabilitado={enviando} />
    </Portada>
  );
}
