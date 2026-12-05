import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { rutaInicial, useSesion } from '../context/SesionContext.jsx';

// Menú «Ver como» de las cuentas de revisión: cambia al perfil de otro rol sin cerrar sesión.
export default function CambiarPerfil() {
  const { usuario, cambiarPerfil } = useSesion();
  const navegar = useNavigate();
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState('');
  if (!usuario?.reviewRoles?.length) return null;

  const alCambiar = async (evento) => {
    const rol = evento.target.value;
    setCambiando(true);
    setError('');
    try {
      const nuevo = await cambiarPerfil(rol);
      navegar(rutaInicial(nuevo.role), { replace: true });
    } catch (fallo) {
      setError(fallo?.message || 'No se pudo cambiar de perfil.');
    } finally {
      setCambiando(false);
    }
  };

  return (
    <div className="cambiar-perfil">
      <label htmlFor="cambiar-perfil">Ver como</label>
      <select id="cambiar-perfil" value={usuario.role} onChange={alCambiar} disabled={cambiando}>
        {usuario.reviewRoles.map(({ role, label }) => <option key={role} value={role}>{label}</option>)}
      </select>
      {error && <p className="pequeno texto-error" role="alert">{error}</p>}
    </div>
  );
}
