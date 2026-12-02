import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useLecturaActiva } from '../hooks/useLecturaActiva.js';
import { api } from '../services/api.js';
import { guardarProgreso, leerDescargado, listarDescargados, progresoLocal, ultimoUsuario } from '../services/librosSinConexion.js';

// Los lectores (pdf.js y epub.js) se cargan solo al abrir un libro.
const LectorPdf = lazy(() => import('../Componentes/lector/LectorPdf.jsx'));
const LectorEpub = lazy(() => import('../Componentes/lector/LectorEpub.jsx'));

// Lector dentro de MENTOR. Primero busca la copia guardada sin conexión; si no hay, la pide al servidor.
export default function LectorLibro({ sinConexion = false }) {
  const { id } = useParams();
  const libroId = Number(id);
  const sesion = useSesion();
  const usuario = sesion?.usuario ?? ultimoUsuario();
  const [libro, setLibro] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState(null);
  const [oscuro, setOscuro] = useState(() => document.documentElement.dataset.tema === 'oscuro');
  const progreso = useRef(null);
  const registrarActividad = useLecturaActiva({ libroId, activo: Boolean(archivo) && usuario?.role === 'student' && !sinConexion });

  useEffect(() => {
    let vivo = true;
    async function cargar() {
      const local = listarDescargados(usuario?.id).find((item) => item.id === libroId);
      let datos = local ?? null;
      if (!sinConexion && navigator.onLine) {
        try { datos = (await api.get(`/library/books/${libroId}`)).data; } catch (fallo) { if (!local) throw fallo; }
      }
      if (!datos) throw new Error('Este libro no está guardado en este dispositivo.');
      const guardado = await leerDescargado(usuario?.id, libroId);
      const bytes = guardado ?? (await api.archivo(`/library/books/${libroId}/content`));
      // La posición más reciente entre la del servidor y la de este dispositivo.
      const enDispositivo = progresoLocal(usuario?.id, libroId);
      const delServidor = datos.progress;
      progreso.current = enDispositivo && (!delServidor || enDispositivo.updatedAt > delServidor.updatedAt) ? enDispositivo.position : delServidor?.position ?? null;
      if (vivo) { setLibro(datos); setArchivo(bytes); }
    }
    cargar().catch((fallo) => vivo && setError(fallo));
    return () => { vivo = false; };
  }, [libroId, usuario?.id, sinConexion]);

  const alCambiar = useCallback((posicion, totalOPorcentaje) => {
    if (!usuario?.id) return;
    const percent = typeof totalOPorcentaje === 'number' && libro?.format === 'pdf' ? Math.round((posicion / totalOPorcentaje) * 100) : totalOPorcentaje ?? null;
    guardarProgreso(usuario.id, libroId, { position: posicion, percent }).catch(() => {});
    registrarActividad();
  }, [usuario?.id, libroId, libro?.format, registrarActividad]);

  const volver = sinConexion ? '/sin-conexion/libros' : '/biblioteca';
  if (error) return <><Link className="volver" to={volver}>← Volver</Link><MensajeError error={error} /></>;
  if (!archivo || !libro) return <Cargando />;
  return (
    <>
      <Link className="volver" to={volver}>← Volver a la biblioteca</Link>
      <h1>{libro.title}</h1>
      <p className="tenue">{libro.authors}{libro.licenseName ? ` · ${libro.licenseName}` : ''}</p>
      <label className="casilla"><input type="checkbox" checked={oscuro} onChange={(evento) => setOscuro(evento.target.checked)} /> Modo oscuro del lector</label>
      <Suspense fallback={<Cargando />}>
        {libro.format === 'pdf'
          ? <LectorPdf bytes={archivo.bytes} paginaInicial={Number(progreso.current) || 1} oscuro={oscuro} alCambiarPagina={alCambiar} alActividad={registrarActividad} />
          : <LectorEpub bytes={archivo.bytes} posicionInicial={progreso.current} oscuro={oscuro} alCambiarPagina={alCambiar} alActividad={registrarActividad} />}
      </Suspense>
    </>
  );
}
