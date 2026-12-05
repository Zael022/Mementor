import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import Layout from '../Componentes/Layout.jsx';
import { Cargando } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';

// El catálogo es público: sin sesión se ve con su marco propio; con sesión, dentro de la app y su menú.
export default function DisenoCatalogo() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <Cargando texto="Verificando sesión…" />;
  if (usuario) return <Layout />;
  return <Suspense fallback={<Cargando />}><Outlet /></Suspense>;
}
