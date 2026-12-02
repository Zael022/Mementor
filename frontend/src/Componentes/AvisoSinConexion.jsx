import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sincronizarProgreso, ultimoUsuario } from '../services/librosSinConexion.js';

// Aviso global de «Sin conexión» (Parte G). Al volver la red, sincroniza el avance de lectura pendiente.
export default function AvisoSinConexion() {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  useEffect(() => {
    const conectado = () => { setEnLinea(true); const usuario = ultimoUsuario(); if (usuario) sincronizarProgreso(usuario.id).catch(() => {}); };
    const desconectado = () => setEnLinea(false);
    window.addEventListener('online', conectado);
    window.addEventListener('offline', desconectado);
    return () => { window.removeEventListener('online', conectado); window.removeEventListener('offline', desconectado); };
  }, []);
  if (enLinea) return null;
  return (
    <div className="aviso-sin-conexion" role="status">
      Sin conexión. MENTOR necesita internet, pero puedes leer tus <Link to="/sin-conexion/libros">libros descargados</Link>.
    </div>
  );
}
