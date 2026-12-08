import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import PanelActividad from '../Componentes/PanelActividad.jsx';
import { useDatos } from '../hooks/useDatos.js';

// «Mi actividad» (Parte B): el estudiante ve exactamente lo que ve su docente sobre él, con qué se mide y para qué.
export default function MiActividad() {
  const cursos = useDatos('/courses?limit=100');
  const [elegido, setElegido] = useState('');
  const curso = elegido || cursos.datos?.[0]?.id || '';
  return (
    <>
      <h1>Mi actividad</h1>
      <section className="tarjeta explicacion-actividad" aria-labelledby="titulo-que-se-mide">
        <h2 id="titulo-que-se-mide">Qué se mide y para qué</h2>
        <p>MENTOR registra solo acciones de aprendizaje: tiempo con la clase abierta y en uso, prácticas, lecciones, entregas y cuántas preguntas haces al tutor. No registra el mouse, las teclas, lo que escribes, capturas de pantalla ni nada fuera de MENTOR. Tocar a las mascotas tampoco cuenta.</p>
        <p>Tu docente ve exactamente esta misma información para darte contexto y ayudarte a tiempo. Ninguno de estos indicadores cambia tu nota. Se guarda mientras dure el curso y se borra al archivarlo.</p>
      </section>
      <MensajeError error={cursos.error} />
      {cursos.datos?.length === 0 && <p className="tenue">Todavía no estás en ningún curso.</p>}
      {cursos.datos?.length > 0 && (
        <Campo etiqueta="Clase" tipo="select" valor={String(curso)} alCambiar={setElegido} opciones={cursos.datos.map((item) => ({ valor: String(item.id), texto: item.title }))} />
      )}
      {curso && <ActividadDelCurso key={curso} curso={curso} />}
    </>
  );
}

function ActividadDelCurso({ curso }) {
  const actividad = useDatos(`/courses/${curso}/activity/me`);
  return (
    <>
      <MensajeError error={actividad.error} />
      {actividad.cargando && <Cargando forma="tarjetas" />}
      <PanelActividad datos={actividad.datos} />
    </>
  );
}
