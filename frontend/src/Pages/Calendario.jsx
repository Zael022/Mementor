import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import VentanaEmergente from '../Componentes/VentanaEmergente.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { NOMBRE_TIPO, diaLocal } from '../utils/busqueda.js';
import { colorDeCurso } from '../utils/cursos.js';
import { enlaceElemento } from '../utils/enlacesCurso.js';

const DIA_MS = 24 * 3600 * 1000;
// Cuántos eventos se ven por día antes de «+N más» (que abre el día completo en una ventana emergente):
// así un día lleno no estira ni desborda el calendario.
const VISIBLES = { mes: 3, semana: 4 };

// Lunes a las 00:00 de la semana que contiene la fecha.
function inicioDeSemana(fecha) {
  const lunes = new Date(fecha);
  lunes.setHours(0, 0, 0, 0);
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
  return lunes;
}
const sumarDias = (fecha, dias) => { const otra = new Date(fecha); otra.setDate(otra.getDate() + dias); return otra; };
const mismoDia = (a, b) => a.toDateString() === b.toDateString();

// Qué se muestra: cada grupo se puede ocultar.
const GRUPOS = [
  { id: 'entregas', texto: 'Entregas', tipos: ['assignment'] },
  { id: 'clases', texto: 'Clases en vivo', tipos: ['session'] },
  { id: 'publicaciones', texto: 'Publicaciones', tipos: ['published'] },
  { id: 'admisiones', texto: 'Admisiones', tipos: ['admission'] },
];

// Enlace de cada evento según el rol (las publicaciones usan el mismo enlace que la búsqueda del curso).
function enlaceDe(item, rol) {
  if (item.type === 'admission') return `/admisiones/solicitudes/${item.applicationId}`;
  if (item.type === 'published') return enlaceElemento({ type: item.kind, id: item.itemId, courseId: item.courseId, lessonId: item.lessonId }, rol);
  if (item.type === 'assignment') return rol === 'student' ? `/estudiante/tareas/${item.id}` : `${rol === 'teacher' ? '/docente' : '/admin'}/cursos/${item.courseId}/tareas`;
  return rol === 'student' ? `/estudiante/cursos/${item.courseId}?seccion=trabajo&ver=clases` : `${rol === 'teacher' ? '/docente' : '/admin'}/cursos/${item.courseId}/clases`;
}

// Etiqueta de texto de cada evento (además del color y el ícono, para no depender solo del color).
function etiquetaDe(item) {
  if (item.type === 'published') return `Publicado · ${NOMBRE_TIPO[item.kind] || 'Contenido'}`;
  if (item.type === 'session') return item.modality === 'in_person' ? 'Clase presencial' : 'Clase en vivo';
  if (item.type === 'assignment') return 'Entrega';
  return 'Admisiones';
}
const ICONO = { published: '✦', session: '●', assignment: '◆', admission: '■' };

function Evento({ item, rol, compacto }) {
  return (
    <li style={{ '--color-clase': colorDeCurso(item.courseId) }} className={`evento ${item.type}`}>
      <Link to={enlaceDe(item, rol)} title={`${etiquetaDe(item)}: ${item.title}`}>
        <span className="evento-etiqueta"><span aria-hidden="true">{ICONO[item.type]} </span>{etiquetaDe(item)}</span>
        {!compacto && <span className="evento-hora">{new Date(item.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</span>}
        <span className="evento-titulo">{item.title}{item.draft ? ' (borrador)' : ''}</span>
        {!compacto && <span className="evento-curso">{item.courseTitle}</span>}
        {!compacto && item.place && <span className="evento-lugar">{item.modality === 'hybrid' ? 'Híbrida' : 'Presencial'} · {item.place}</span>}
      </Link>
    </li>
  );
}

// Día completo en una ventana emergente: todos los eventos con su hora, curso y lugar.
function DiaCompleto({ dia, eventos, feriados, rol, alCerrar }) {
  const ordenados = [...eventos].sort((a, b) => new Date(a.at) - new Date(b.at));
  const resumen = `${ordenados.length} ${ordenados.length === 1 ? 'evento' : 'eventos'}${feriados.length ? ` · ${feriados.map((item) => item.name).join(', ')}` : ''}`;
  return (
    <VentanaEmergente titulo={dia.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} subtitulo={resumen} alCerrar={alCerrar} cerrarAlTocarFuera>
      <ul className="calendario-dialogo-lista">
        {ordenados.map((item) => <Evento key={`${item.type}-${item.id}`} item={item} rol={rol} />)}
      </ul>
    </VentanaEmergente>
  );
}

// Calendario semanal o mensual con entregas, clases en vivo y lo publicado en cada clase.
export default function Calendario() {
  const { usuario } = useSesion();
  const [vista, setVista] = useState('semana');
  const [ancla, setAncla] = useState(() => new Date());
  const [curso, setCurso] = useState('');
  const [ocultos, setOcultos] = useState([]);
  const [irAFecha, setIrAFecha] = useState(() => diaLocal());
  // Días que la persona abrió para ver todos sus eventos.
  const [diaAbierto, setDiaAbierto] = useState(null);

  // Rango visible: la semana, o el mes completo en semanas de lunes a domingo (máximo 6).
  const primerDiaMes = new Date(ancla.getFullYear(), ancla.getMonth(), 1);
  const inicio = vista === 'semana' ? inicioDeSemana(ancla) : inicioDeSemana(primerDiaMes);
  const ultimoDiaMes = new Date(ancla.getFullYear(), ancla.getMonth() + 1, 0);
  const semanas = vista === 'semana' ? 1 : Math.ceil(((ultimoDiaMes - inicio) / DIA_MS + 1) / 7);
  const dias = Array.from({ length: semanas * 7 }, (_, indice) => sumarDias(inicio, indice));
  const fin = sumarDias(inicio, semanas * 7);

  const ruta = `/me/calendar?from=${inicio.toISOString()}&to=${fin.toISOString()}${curso ? `&courseId=${curso}` : ''}`;
  const calendario = useDatos(ruta);
  // Feriados de Costa Rica (API externa consultada por el backend); si falla, el calendario sigue funcionando.
  const feriados = useDatos(`/indicators/holidays?year=${inicio.getFullYear()}`);
  const feriadosFin = useDatos(fin.getFullYear() !== inicio.getFullYear() ? `/indicators/holidays?year=${fin.getFullYear()}` : null);
  const listaFeriados = [...(feriados.datos || []), ...(feriadosFin.datos || [])];
  const cursos = useDatos('/courses?limit=100');
  const opciones = cursos.datos || [];

  const tiposOcultos = new Set(GRUPOS.filter((grupo) => ocultos.includes(grupo.id)).flatMap((grupo) => grupo.tipos));
  const eventos = (calendario.datos?.items || []).filter((item) => !tiposOcultos.has(item.type));
  const grupos = GRUPOS.filter((grupo) => grupo.id !== 'admisiones' || usuario.role !== 'student');
  const inicioCurso = curso ? calendario.datos?.courses?.find((item) => String(item.id) === String(curso))?.startedAt : null;
  const hoy = new Date();

  const mover = (unidades, tipo) => {
    const otra = new Date(ancla);
    if (tipo === 'mes') otra.setMonth(otra.getMonth() + unidades, 1);
    else otra.setDate(otra.getDate() + unidades * 7);
    setAncla(otra);
  };
  const titulo = vista === 'semana'
    ? `Del ${dias[0].toLocaleDateString('es', { day: 'numeric', month: 'short' })} al ${dias[6].toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : ancla.toLocaleDateString('es', { month: 'long', year: 'numeric' });

  return (
    <>
      <div className="calendario-barra">
        <h1>Calendario</h1>
        <Campo etiqueta="Clase" tipo="select" valor={curso} alCambiar={setCurso}
          opciones={[{ valor: '', texto: 'Todas las clases' }, ...opciones.map((item) => ({ valor: item.id, texto: item.title }))]} />
        <div className="chips" role="group" aria-label="Vista del calendario">
          {[['semana', 'Semana'], ['mes', 'Mes']].map(([id, texto]) => (
            <button key={id} type="button" className={`chip ${vista === id ? 'activo' : ''}`} aria-pressed={vista === id} onClick={() => setVista(id)}>{texto}</button>
          ))}
        </div>
      </div>

      <div className="calendario-controles">
        <div className="calendario-navegar">
          <button type="button" className="boton secundario" aria-label={vista === 'mes' ? 'Mes anterior' : 'Semana anterior'} onClick={() => mover(-1, vista)}>‹</button>
          <span className="calendario-titulo" aria-live="polite">{titulo}</span>
          <button type="button" className="boton secundario" aria-label={vista === 'mes' ? 'Mes siguiente' : 'Semana siguiente'} onClick={() => mover(1, vista)}>›</button>
          <button type="button" className="boton-texto" onClick={() => setAncla(new Date())}>Hoy</button>
          {inicioCurso && <button type="button" className="boton-texto" onClick={() => setAncla(new Date(inicioCurso))}>Inicio del curso</button>}
        </div>
        <form className="calendario-ir" onSubmit={(evento) => { evento.preventDefault(); if (irAFecha) { const [a, m, d] = irAFecha.split('-').map(Number); setAncla(new Date(a, m - 1, d)); } }}>
          <Campo etiqueta="Ir a fecha" tipo="date" valor={irAFecha} alCambiar={setIrAFecha} />
          <button type="submit" className="boton secundario" disabled={!irAFecha}>Ir</button>
        </form>
        <fieldset className="calendario-mostrar">
          <legend>Mostrar</legend>
          {grupos.map((grupo) => (
            <label key={grupo.id} className={`casilla mostrar-${grupo.id}`}>
              <input type="checkbox" checked={!ocultos.includes(grupo.id)}
                onChange={(evento) => setOcultos((lista) => (evento.target.checked ? lista.filter((id) => id !== grupo.id) : [...lista, grupo.id]))} />
              {grupo.texto}
            </label>
          ))}
        </fieldset>
      </div>

      <MensajeError error={calendario.error} />
      {calendario.cargando && !calendario.datos && <Cargando texto="Cargando el calendario…" />}
      <div className={vista === 'mes' ? 'calendario-mes-desplazable' : undefined}
        role={vista === 'mes' ? 'region' : undefined} aria-label={vista === 'mes' ? 'Cuadrícula mensual' : undefined}
        tabIndex={vista === 'mes' ? 0 : undefined}>
      {vista === 'mes' && (
        <div className="calendario-cabecera-mes" aria-hidden="true">
          {dias.slice(0, 7).map((dia) => <span key={dia.toISOString()}>{dia.toLocaleDateString('es', { weekday: 'short' })}</span>)}
        </div>
      )}
      <div className={vista === 'semana' ? 'calendario-semana' : 'calendario-mes'}>
        {dias.map((dia) => {
          const delDia = eventos.filter((item) => mismoDia(new Date(item.at), dia));
          const fuera = vista === 'mes' && dia.getMonth() !== ancla.getMonth();
          const sobran = Math.max(0, delDia.length - VISIBLES[vista]);
          const visibles = delDia.slice(0, VISIBLES[vista]);
          return (
            <section key={dia.toISOString()} className={`calendario-dia ${mismoDia(dia, hoy) ? 'hoy' : ''} ${fuera ? 'fuera-de-mes' : ''}`}
              aria-label={`${dia.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}${delDia.length ? `, ${delDia.length} ${delDia.length === 1 ? 'evento' : 'eventos'}` : ''}`}>
              <header>
                {listaFeriados.filter((item) => item.date === diaLocal(dia)).map((item) => <span key={item.name} className="feriado">{item.name}</span>)}
                {vista === 'semana' && <span className="dia-nombre">{dia.toLocaleDateString('es', { weekday: 'short' })}</span>}
                <span className="dia-numero">{dia.getDate()}</span>
              </header>
              <ul>
                {visibles.map((item) => <Evento key={`${item.type}-${item.id}`} item={item} rol={usuario.role} compacto={vista === 'mes'} />)}
              </ul>
              {sobran > 0 && (
                <button type="button" className="calendario-mas" aria-haspopup="dialog" onClick={() => setDiaAbierto(dia)}>
                  +{sobran} más<span className="solo-lector">: ver los {delDia.length} eventos del día</span>
                </button>
              )}
            </section>
          );
        })}
      </div>
      </div>
      {calendario.datos && eventos.length === 0 && <p className="tenue">No hay entregas, clases ni publicaciones en {vista === 'semana' ? 'esta semana' : 'este mes'}.</p>}
      {diaAbierto && (
        <DiaCompleto dia={diaAbierto} rol={usuario.role} alCerrar={() => setDiaAbierto(null)}
          eventos={eventos.filter((item) => mismoDia(new Date(item.at), diaAbierto))}
          feriados={listaFeriados.filter((item) => item.date === diaLocal(diaAbierto))} />
      )}
    </>
  );
}
