import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import Pomodoro from '../Componentes/Pomodoro.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

const METRICAS = [
  { valor: 'focus_minutes', texto: 'Minutos de enfoque' },
  { valor: 'lessons', texto: 'Lecciones completadas' },
  { valor: 'custom', texto: 'Meta propia (avance a mano)' },
];
const PERIODOS = [{ valor: 'week', texto: 'Cada semana' }, { valor: 'month', texto: 'Cada mes' }, { valor: 'total', texto: 'En total' }];
const UNIDAD = { focus_minutes: 'min', lessons: 'lecciones', custom: '' };
const texto = (lista, valor) => lista.find((o) => o.valor === valor)?.texto || valor;
const META_VACIA = { title: '', metric: 'focus_minutes', period: 'week', target: '60', courseId: '' };

// Accesos a lo que ya existe en la plataforma, según el rol.
const ATAJOS = {
  student: [
    { to: '/estudiante/plan', texto: 'Mi plan de estudio y recomendaciones' },
    { to: '/estudiante/progreso', texto: 'Mi progreso' },
    { to: '/tarjetas', texto: 'Tarjetas de estudio' },
    { to: '/mi-conocimiento', texto: 'Mi base de conocimiento' },
    { to: '/biblioteca', texto: 'Biblioteca' },
  ],
  learner: [
    { to: '/aprendiz/inicio', texto: 'Mis cursos y recomendaciones' },
    { to: '/aprendiz/aprendizaje', texto: 'Mi aprendizaje: diagnóstico y rutas' },
    { to: '/tarjetas', texto: 'Tarjetas de estudio' },
    { to: '/mi-conocimiento', texto: 'Mi base de conocimiento' },
    { to: '/catalogo', texto: 'Catálogo de cursos' },
    { to: '/biblioteca', texto: 'Biblioteca' },
  ],
};

function ResumenEnfoque({ enfoque }) {
  return (
    <section className="tarjeta" aria-labelledby="titulo-resumen-enfoque">
      <h2 id="titulo-resumen-enfoque">Tu enfoque</h2>
      <dl className="lista-datos">
        <dt>Hoy</dt><dd>{enfoque.today.minutes} min · {enfoque.today.completed} {enfoque.today.completed === 1 ? 'bloque completo' : 'bloques completos'}</dd>
        <dt>Esta semana</dt><dd>{enfoque.week.minutes} min</dd>
      </dl>
      {enfoque.recent.length > 0 && (
        <>
          <h3>Últimos bloques</h3>
          <ul className="lista-simple">
            {enfoque.recent.slice(0, 5).map((s) => (
              <li key={s.id}>
                <span>{s.label || s.course?.title || 'Enfoque libre'} <span className="tenue pequeno">{new Date(s.startedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span></span>
                <span className={`insignia ${s.completed ? 'active' : 'draft'}`}>{s.focusMinutes} min{s.completed ? '' : ' · detenido'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// Metas (componente 50): el avance de enfoque y lecciones se calcula solo.
function Metas({ cursos }) {
  const metas = useDatos('/me/goals');
  const [datos, setDatos] = useState(META_VACIA);
  const [creando, setCreando] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();

  async function crear(evento) {
    evento.preventDefault();
    const cuerpo = { title: datos.title, metric: datos.metric, period: datos.metric === 'custom' ? 'total' : datos.period, target: Number(datos.target), courseId: datos.courseId ? Number(datos.courseId) : null };
    if (await ejecutar(() => api.post('/me/goals', cuerpo))) { setDatos(META_VACIA); setCreando(false); metas.recargar(); }
  }
  async function cambiar(meta, cuerpo) {
    if (await ejecutar(() => api.patch(`/me/goals/${meta.id}`, cuerpo))) metas.recargar();
  }
  async function borrar(meta) {
    if (await confirmarAccion(`¿Borrar la meta «${meta.title}»?`) && await ejecutar(() => api.delete(`/me/goals/${meta.id}`))) metas.recargar();
  }

  return (
    <section className="tarjeta" aria-labelledby="titulo-metas">
      <div className="seccion-cabecera">
        <h2 id="titulo-metas">Metas</h2>
        {!creando && <button type="button" className="boton secundario" onClick={() => setCreando(true)}>Nueva meta</button>}
      </div>
      {creando && (
        <form onSubmit={crear} className="formulario-meta">
          <Campo etiqueta="Meta" valor={datos.title} alCambiar={(title) => setDatos({ ...datos, title })} required minLength={3} maxLength={160} placeholder="Estudiar una hora a la semana" />
          <div className="fila-formulario">
            <Campo etiqueta="Qué se mide" tipo="select" valor={datos.metric} alCambiar={(metric) => setDatos({ ...datos, metric })} opciones={METRICAS} />
            {datos.metric !== 'custom' && <Campo etiqueta="Periodo" tipo="select" valor={datos.period} alCambiar={(period) => setDatos({ ...datos, period })} opciones={PERIODOS} />}
            <Campo etiqueta="Objetivo" tipo="number" valor={datos.target} alCambiar={(target) => setDatos({ ...datos, target })} min={1} max={100000} required />
          </div>
          {datos.metric !== 'custom' && cursos.length > 0 && (
            <Campo etiqueta="Curso (opcional)" tipo="select" valor={datos.courseId} alCambiar={(courseId) => setDatos({ ...datos, courseId })}
              opciones={[{ valor: '', texto: 'Todos mis cursos' }, ...cursos.map((c) => ({ valor: String(c.id), texto: c.title }))]} />
          )}
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>Guardar meta</button>
            <button type="button" className="boton secundario" onClick={() => setCreando(false)}>Cancelar</button>
          </div>
        </form>
      )}
      <MensajeError error={error || metas.error} />
      {metas.cargando && !metas.datos && <Cargando />}
      {metas.datos?.length === 0 && !creando && <p className="tenue">Aún no tienes metas. Ponte una pequeña para empezar.</p>}
      <ul className="lista-metas">
        {metas.datos?.map((meta) => {
          const porcentaje = Math.min(100, Math.round((meta.progress / meta.target) * 100));
          return (
            <li key={meta.id} className={meta.status === 'achieved' ? 'lograda' : undefined}>
              <div className="meta-cabecera">
                <strong>{meta.title}</strong>
                {meta.status === 'achieved' && <span className="insignia active">Lograda</span>}
              </div>
              <BarraProgreso valor={porcentaje} etiqueta={`Avance de ${meta.title}`}
                textoValor={`${meta.progress} de ${meta.target} ${UNIDAD[meta.metric]}`.trim()} mostrarPorcentaje />
              <p className="tenue pequeno">
                {texto(METRICAS, meta.metric)} · {meta.metric === 'custom' ? 'en total' : texto(PERIODOS, meta.period).toLowerCase()}
                {meta.course && ` · ${meta.course.title}`} · {meta.progress} de {meta.target} {UNIDAD[meta.metric]}
              </p>
              <div className="acciones">
                {meta.metric === 'custom' && meta.status === 'active' && (
                  <button type="button" className="boton secundario" disabled={enviando} onClick={() => cambiar(meta, { manualProgress: meta.progress + 1 })}>Sumar 1</button>
                )}
                <button type="button" className="boton secundario" disabled={enviando} onClick={() => cambiar(meta, { status: 'archived' })}>Archivar</button>
                <button type="button" className="boton secundario" disabled={enviando} onClick={() => borrar(meta)}>Borrar</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Un apunte, con edición en el lugar.
function Apunte({ nota, enviando, alGuardar, alBorrar, alFijar }) {
  const [editando, setEditando] = useState(false);
  const [datos, setDatos] = useState({ title: nota.title, body: nota.body });
  if (editando) {
    return (
      <li className="tarjeta apunte">
        <form onSubmit={async (evento) => { evento.preventDefault(); if (await alGuardar(datos)) setEditando(false); }}>
          <Campo etiqueta="Título" valor={datos.title} alCambiar={(title) => setDatos({ ...datos, title })} required maxLength={160} />
          <Campo etiqueta="Apunte" tipo="textarea" filas={6} valor={datos.body} alCambiar={(body) => setDatos({ ...datos, body })} maxLength={20000} />
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando}>Guardar</button>
            <button type="button" className="boton secundario" onClick={() => { setDatos({ title: nota.title, body: nota.body }); setEditando(false); }}>Cancelar</button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li className={`tarjeta apunte${nota.pinned ? ' fijado' : ''}`}>
      <div className="meta-cabecera">
        <h3>{nota.title}</h3>
        {nota.pinned && <span className="insignia pending">Fijado</span>}
      </div>
      <p className="texto-mensaje">{nota.body}</p>
      <p className="tenue pequeno">{nota.course ? `${nota.course.title} · ` : ''}Editado el {new Date(nota.updatedAt).toLocaleDateString('es')}</p>
      <div className="acciones">
        <button type="button" className="boton secundario" onClick={() => setEditando(true)}>Editar</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={alFijar}>{nota.pinned ? 'Desfijar' : 'Fijar'}</button>
        <button type="button" className="boton secundario" disabled={enviando} onClick={alBorrar}>Borrar</button>
      </div>
    </li>
  );
}

// Apuntes personales (componente 45): privados y con búsqueda.
function Apuntes({ cursos }) {
  const [busqueda, setBusqueda] = useState('');
  const [consulta, setConsulta] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => setConsulta(busqueda.trim()), 300);
    return () => clearTimeout(espera);
  }, [busqueda]);
  const apuntes = useDatos(`/me/notes${consulta ? `?q=${encodeURIComponent(consulta)}` : ''}`);
  const [nuevo, setNuevo] = useState({ title: '', body: '', courseId: '' });
  const { enviando, error, ejecutar } = useEnvio();

  async function crear(evento) {
    evento.preventDefault();
    const cuerpo = { title: nuevo.title, body: nuevo.body, courseId: nuevo.courseId ? Number(nuevo.courseId) : null };
    if (await ejecutar(() => api.post('/me/notes', cuerpo))) { setNuevo({ title: '', body: '', courseId: nuevo.courseId }); apuntes.recargar(); }
  }
  const actualizar = async (nota, cuerpo) => {
    const hecho = await ejecutar(() => api.patch(`/me/notes/${nota.id}`, cuerpo));
    if (hecho) apuntes.recargar();
    return Boolean(hecho);
  };
  async function borrar(nota) {
    if (await confirmarAccion(`¿Borrar el apunte «${nota.title}»?`) && await ejecutar(() => api.delete(`/me/notes/${nota.id}`))) apuntes.recargar();
  }

  return (
    <section className="tarjeta" aria-labelledby="titulo-apuntes">
      <h2 id="titulo-apuntes">Apuntes</h2>
      <p className="tenue">Solo tú los ves. Úsalos para ideas, dudas o resúmenes propios.</p>
      <form onSubmit={crear} className="formulario-apunte">
        <div className="fila-formulario">
          <Campo etiqueta="Título del apunte" valor={nuevo.title} alCambiar={(title) => setNuevo({ ...nuevo, title })} required maxLength={160} />
          {cursos.length > 0 && (
            <Campo etiqueta="Curso" tipo="select" valor={nuevo.courseId} alCambiar={(courseId) => setNuevo({ ...nuevo, courseId })}
              opciones={[{ valor: '', texto: 'Sin curso' }, ...cursos.map((c) => ({ valor: String(c.id), texto: c.title }))]} />
          )}
        </div>
        <Campo etiqueta="Texto" tipo="textarea" filas={3} valor={nuevo.body} alCambiar={(body) => setNuevo({ ...nuevo, body })} maxLength={20000} />
        <button type="submit" className="boton" disabled={enviando || !nuevo.title.trim()}>Guardar apunte</button>
      </form>
      <form role="search" onSubmit={(evento) => evento.preventDefault()} className="buscador-apuntes">
        <Campo etiqueta="Buscar en mis apuntes" tipo="search" valor={busqueda} alCambiar={setBusqueda} maxLength={100} />
      </form>
      <MensajeError error={error || apuntes.error} />
      {apuntes.cargando && !apuntes.datos && <Cargando />}
      {apuntes.datos?.length === 0 && <p className="tenue">{consulta ? `Ningún apunte contiene «${consulta}».` : 'Todavía no tienes apuntes.'}</p>}
      <ul className="lista-apuntes">
        {apuntes.datos?.map((nota) => (
          <Apunte key={`${nota.id}-${nota.updatedAt}`} nota={nota} enviando={enviando}
            alGuardar={(cuerpo) => actualizar(nota, cuerpo)} alFijar={() => actualizar(nota, { pinned: !nota.pinned })} alBorrar={() => borrar(nota)} />
        ))}
      </ul>
    </section>
  );
}

// Fase 4b: espacio personal de estudiantes y aprendices (componentes 45, 49 y 50). Nada de aquí lo ve el personal.
export default function MiEspacio() {
  const { usuario } = useSesion();
  const enfoque = useDatos('/me/focus');
  const cursos = useDatos('/me/space/courses');
  return (
    <>
      <h1>Mi espacio</h1>
      <p className="tenue">Tu rincón privado para concentrarte, ponerte metas y guardar apuntes. Tu docente y tu institución no ven nada de esta página.</p>
      <MensajeError error={enfoque.error || cursos.error} />
      {enfoque.cargando && !enfoque.datos && <Cargando forma="lista" />}
      <div className="rejilla-espacio">
        {enfoque.datos?.enabled && <Pomodoro abierta={enfoque.datos.open} cursos={cursos.datos || []} alCambiar={enfoque.recargar} />}
        {enfoque.datos?.enabled && <ResumenEnfoque enfoque={enfoque.datos} />}
      </div>
      {enfoque.datos && !enfoque.datos.enabled && <EstadoVacio titulo="Temporizador no disponible" detalle="La plataforma desactivó el temporizador por ahora. Tus metas y apuntes siguen aquí." />}
      <Metas cursos={cursos.datos || []} />
      <Apuntes cursos={cursos.datos || []} />
      <nav className="tarjeta" aria-label="Atajos">
        <h2>Atajos</h2>
        <ul className="lista-simple">
          {(ATAJOS[usuario.role] || []).map((atajo) => <li key={atajo.to}><Link to={atajo.to}>{atajo.texto}</Link></li>)}
        </ul>
      </nav>
    </>
  );
}
