import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { anunciar } from './Anunciador.jsx';
import { useMascotasVisibles } from './Mascota.jsx';
import { registrarCelebracion } from '../services/confirmacion.js';
import './Confirmaciones.css';

const Orbi = lazy(() => import('./Orbi.jsx'));
const VISIBLE_MS = 2600;

// Orbi celebra unos segundos abajo a la derecha cuando se guarda algo importante.
// Con las mascotas ocultas solo se anuncia el mensaje a los lectores de pantalla.
export default function OrbiGuardado() {
  const mascotas = useMascotasVisibles();
  const [aviso, setAviso] = useState(null);
  const temporizador = useRef(0);
  useEffect(() => registrarCelebracion((texto) => {
    anunciar(texto);
    if (!mascotas) return;
    clearTimeout(temporizador.current);
    setAviso((previo) => ({ texto, vez: (previo?.vez ?? 0) + 1 }));
    temporizador.current = setTimeout(() => setAviso(null), VISIBLE_MS);
  }), [mascotas]);
  useEffect(() => () => clearTimeout(temporizador.current), []);
  if (!aviso) return null;
  return (
    <div className="orbi-guardado" key={aviso.vez} aria-hidden="true">
      <Suspense fallback={null}><Orbi estado="celebrando" ancho={52} animacion={1} parpadeo={false} /></Suspense>
      <span>{aviso.texto}</span>
    </div>
  );
}
