import { useId, useState } from 'react';

// Panel de indicadores de dedicación (Parte B). Lo usan «Mi actividad» y el docente: así ambos ven lo mismo.
// Lenguaje descriptivo, nunca acusatorio, y comparación solo con la semana anterior de la misma persona.

export const RECORDATORIO = 'Estos indicadores no miden el aprendizaje por sí solos. Sirven como contexto y no cambian la nota.';

const diaCorto = (dia) => {
  const [anio, mes, fecha] = dia.split('-').map(Number);
  return new Date(anio, mes - 1, fecha).toLocaleDateString('es', { weekday: 'short', day: 'numeric' });
};

function Comparacion({ actual, previo, unidad }) {
  if (previo === undefined || previo === null) return null;
  const diferencia = actual - previo;
  const texto = diferencia === 0 ? 'igual que la semana anterior' : `${Math.abs(diferencia)} ${unidad} ${diferencia > 0 ? 'más' : 'menos'} que la semana anterior (${previo})`;
  return <span className="tenue pequeno bloque">{texto}</span>;
}

// Barras simples con su tabla alternativa accesible.
function GraficoMinutos({ dias }) {
  const id = useId();
  const [elegido, setElegido] = useState(null);
  const activo = dias.find((dia) => dia.day === elegido);
  const maximo = Math.max(1, ...dias.map((dia) => dia.minutes));
  return (
    <figure className="grafico-minutos" aria-labelledby={`${id}-titulo`}>
      <figcaption id={`${id}-titulo`}>Minutos activos por día (últimos 14 días)</figcaption>
      <div className="barras">
        {dias.map((dia) => (
          <button type="button" key={dia.day} className="barra-dia" aria-label={`${diaCorto(dia.day)}, ${dia.minutes} min`}
            aria-pressed={elegido === dia.day} onClick={() => setElegido(dia.day)}>
            <span className="barra" style={{ height: `${Math.round((dia.minutes / maximo) * 100)}%` }} />
            <span className="barra-etiqueta">{diaCorto(dia.day).split(' ')[1]}</span>
          </button>
        ))}
      </div>
      <p role="status">{activo ? `${diaCorto(activo.day)} · ${activo.minutes} min` : 'Selecciona un día para consultar sus minutos.'}</p>
      <details>
        <summary>Ver como tabla</summary>
        <table className="tabla">
          <thead><tr><th scope="col">Día</th><th scope="col">Minutos activos</th></tr></thead>
          <tbody>{dias.map((dia) => <tr key={dia.day}><td>{diaCorto(dia.day)}</td><td>{dia.minutes}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

function Tarjeta({ titulo, explicacion, children }) {
  return (
    <section className="tarjeta indicador" aria-label={titulo}>
      <h3>{titulo}</h3>
      {children}
      <p className="tenue pequeno explicacion">{explicacion}</p>
    </section>
  );
}

export default function PanelActividad({ datos, compacto = false }) {
  if (!datos) return null;
  if (!datos.hasData) return <p className="tenue">Aún no hay suficiente actividad para mostrar tendencias.</p>;
  const { activeTime: tiempo, practice: practica, lessons: lecciones, consistency: constancia, tutor, assignments: tareas, alerts: alertas } = datos;
  return (
    <div className={`panel-actividad ${compacto ? 'compacto' : ''}`}>
      <p className="recordatorio-indicadores">{RECORDATORIO}</p>
      {alertas.length > 0 && (
        <ul className="alertas-actividad" aria-label="Avisos">
          {alertas.map((alerta) => <li key={alerta.code}>{alerta.text}</li>)}
        </ul>
      )}
      <div className="rejilla-indicadores">
        <Tarjeta titulo="Tiempo activo" explicacion="Minutos con la página de la clase visible y alguna acción en los últimos 2 minutos. No mide la calidad del estudio.">
          <p className="cifra">{tiempo.weekMinutes} min <span className="tenue pequeno">en 7 días</span></p>
          <Comparacion actual={tiempo.weekMinutes} previo={tiempo.previousWeekMinutes} unidad="min" />
        </Tarjeta>
        {datos.reading && (
          <Tarjeta titulo="Lectura" explicacion="Tiempo con un libro del curso abierto y cambiando de página o desplazándose. Se muestra aparte: no cuenta en el tiempo activo ni en los avisos.">
            <p className="cifra">{datos.reading.weekMinutes} min <span className="tenue pequeno">en 7 días</span></p>
            <span className="tenue pequeno bloque">En total: {(datos.reading.totalMinutes / 60).toFixed(1).replace('.', ',')} h</span>
          </Tarjeta>
        )}
        <Tarjeta titulo="Constancia" explicacion="Días con alguna actividad de aprendizaje (lecciones, prácticas, entregas o preguntas al tutor).">
          <p className="cifra">Practicó {constancia.activeDaysWeek} {constancia.activeDaysWeek === 1 ? 'día' : 'días'} <span className="tenue pequeno">de 7</span></p>
          <Comparacion actual={constancia.activeDaysWeek} previo={constancia.activeDaysPreviousWeek} unidad="días" />
          <span className="tenue pequeno bloque">Racha actual: {constancia.currentStreak} · mejor racha: {constancia.bestStreak}</span>
        </Tarjeta>
        <Tarjeta titulo="Prácticas" explicacion="Práctica diaria, quizzes rápidos, Parejas, evaluaciones y repaso. Un reintento es volver a intentar algo que no salió perfecto.">
          <p className="cifra">{practica.week.intentos} {practica.week.intentos === 1 ? 'práctica' : 'prácticas'}</p>
          <Comparacion actual={practica.week.intentos} previo={practica.previousWeek.intentos} unidad="prácticas" />
          <span className="tenue pequeno bloque">{practica.week.respondidas} preguntas respondidas, {practica.week.aciertos} acertadas, {practica.week.reintentos} reintentos</span>
        </Tarjeta>
        <Tarjeta titulo="Lecciones" explicacion="Lecciones abiertas con tiempo activo y lecciones marcadas como completadas.">
          <p className="cifra">{lecciones.openedWeek} abiertas · {lecciones.completedWeek} completadas</p>
          <span className="tenue pequeno bloque">{lecciones.completedTotal} completadas en total</span>
        </Tarjeta>
        <Tarjeta titulo="Tutor" explicacion="Cantidad de preguntas al tutor. El contenido de las preguntas no se usa para estos indicadores.">
          <p className="cifra">{tutor.questionsWeek} {tutor.questionsWeek === 1 ? 'pregunta' : 'preguntas'}</p>
          <Comparacion actual={tutor.questionsWeek} previo={tutor.questionsPreviousWeek} unidad="preguntas" />
        </Tarjeta>
        <Tarjeta titulo="Entregas" explicacion="Tareas entregadas antes o después de la fecha, y tareas vencidas sin entrega.">
          <p className="cifra">{tareas.onTime} a tiempo · {tareas.late} tarde</p>
          <span className="tenue pequeno bloque">{tareas.missing} vencidas sin entregar</span>
        </Tarjeta>
      </div>
      {!compacto && <GraficoMinutos dias={tiempo.byDay} />}
      {!compacto && practica.improvement.length > 0 && (
        <section aria-labelledby="titulo-mejora">
          <h3 id="titulo-mejora">Mejora entre el primer y el último intento</h3>
          <table className="tabla">
            <thead><tr><th scope="col">Actividad</th><th scope="col">Intentos</th><th scope="col">Primer intento</th><th scope="col">Último intento</th></tr></thead>
            <tbody>{practica.improvement.map((fila) => <tr key={fila.title}><td>{fila.title}</td><td>{fila.attempts}</td><td>{fila.firstPct} %</td><td>{fila.lastPct} %</td></tr>)}</tbody>
          </table>
        </section>
      )}
      {!compacto && lecciones.timeByLesson.length > 0 && (
        <section aria-labelledby="titulo-tiempo-lecciones">
          <h3 id="titulo-tiempo-lecciones">Tiempo activo por lección (14 días)</h3>
          <ul>{lecciones.timeByLesson.map((fila) => <li key={fila.lessonId}>{fila.title}: {fila.minutes} min</li>)}</ul>
        </section>
      )}
    </div>
  );
}
