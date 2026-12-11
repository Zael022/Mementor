import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import AccesoRapido from '../Componentes/AccesoRapido.jsx';
import Icono from '../Componentes/Iconos.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import Portada from '../Componentes/Portada.jsx';
import ParticulasContrasena from '../Componentes/ParticulasContrasena.jsx';
import { CampoBrillo, DegradadoInferior, EscenaOrbitas, RevelarCaja } from '../Componentes/ui/InicioSesionAnimado.jsx';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { rutaInicial, useSesion } from '../context/SesionContext.jsx';
import { useEnvio } from '../hooks/useEnvio.js';

// Íconos propios que giran detrás del título (decorativos): tres anillos, algunos en sentido inverso.
const ORBITAS = [
  { icono: 'libro', radio: 120, duracion: 22, retraso: 0, trazo: true },
  { icono: 'tarjetas', radio: 120, duracion: 22, retraso: 11, trazo: false },
  { icono: 'video', radio: 200, duracion: 30, retraso: 0, inverso: true, tamano: 52, trazo: true },
  { icono: 'progreso', radio: 200, duracion: 30, retraso: 10, inverso: true, tamano: 52, trazo: false },
  { icono: 'calendario', radio: 200, duracion: 30, retraso: 20, inverso: true, tamano: 52, trazo: false },
  { icono: 'foro', radio: 285, duracion: 38, retraso: 5, tamano: 48, trazo: true },
  { icono: 'ruta', radio: 285, duracion: 38, retraso: 24, tamano: 48, trazo: false },
];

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
    <Portada titulo="Iniciar sesión" escena={<EscenaOrbitas elementos={ORBITAS} />}>
      <form onSubmit={enviar} ref={formulario} className="formulario-acceso">
        <ParticulasContrasena ref={particulas} contenedor={formulario} />
        {vencida && <Aviso tipo="error">Tu sesión venció. Vuelve a ingresar para continuar.</Aviso>}
        <RevelarCaja orden={0}>
          <CampoBrillo etiqueta="Correo" tipo="email" valor={email} alCambiar={setEmail} autoComplete="username" required />
        </RevelarCaja>
        <RevelarCaja orden={1}>
          <CampoBrillo etiqueta="Contraseña" tipo={mostrarPassword ? 'text' : 'password'} valor={password} alCambiar={setPassword} autoComplete="current-password" required
            accesorio={<button type="button" className="campo-accesorio" aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={mostrarPassword} onClick={() => setMostrarPassword((visible) => !visible)}><Icono nombre={mostrarPassword ? 'ojoCerrado' : 'ojo'} /></button>} />
        </RevelarCaja>
        <MensajeError error={error} />
        <RevelarCaja orden={2}>
          <button type="submit" className="boton-acceso" disabled={enviando} aria-busy={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
            <DegradadoInferior />
          </button>
        </RevelarCaja>
        <RevelarCaja orden={3}>
          <p className="pequeno"><Link className="enlace-tactil" to="/recuperar">¿Olvidaste tu contraseña?</Link></p>
          <p className="pequeno">¿Aprendes por tu cuenta? <Link className="enlace-tactil" to="/registro">Crea una cuenta personal</Link></p>
          <p className="tenue pequeno">Las cuentas de estudiantes y docentes de una institución se crean por invitación de su administración.</p>
        </RevelarCaja>
      </form>
      <AccesoRapido alEntrar={entrarRapido} deshabilitado={enviando} />
    </Portada>
  );
}
