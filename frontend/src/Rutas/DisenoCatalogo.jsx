import { lazy, Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Cargando } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';

const Layout = lazy(() => import('../Componentes/Layout.jsx'));

// El catálogo es público: sin sesión se ve con su marco propio; con sesión, dentro de la app y su menú.
export default function DisenoCatalogo() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <Cargando texto="Verificando sesión…" />;
  if (usuario) return <Suspense fallback={<Cargando />}><Layout /></Suspense>;
  return <Suspense fallback={<Cargando />}><Outlet /></Suspense>;
}
