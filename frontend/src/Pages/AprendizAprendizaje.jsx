import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { anunciar } from '../Componentes/Anunciador.jsx';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import ProyectosAprendiz from '../Componentes/ProyectosAprendiz.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';
import { ESTADO_DIAGNOSTICO, IDIOMAS, NIVELES, NIVEL_TEXTO } from '../utils/aprendizaje.js';
import { fechaHora } from '../utils/fechas.js';

// Fase 5a (24): perfil voluntario. Todo es opcional y se puede cambiar cuando quieras.
function Perfil({ perfil, alGuardar }) {
  const [datos, setDatos] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  useEffect(() => {
    if (perfil) setDatos({ interests: perfil.interests.join(', '), goals: perfil.goals ?? '', level: perfil.level ?? '', language: perfil.language ?? '', weeklyMinutes: perfil.weeklyMinutes ? String(perfil.weeklyMinutes) : '' });
  }, [perfil]);
  if (!datos) return null;
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = {
      interests: datos.interests.split(',').map((tema) => tema.trim()).filter(Boolean).slice(0, 10),
      goals: datos.goals.trim(), level: datos.level, language: datos.language,
      weeklyMinutes: datos.weeklyMinutes ? Number(datos.weeklyMinutes) : null,
    };
    if (await ejecutar(() => api.put('/me/learning/profile', cuerpo))) { anunciar('Perfil guardado.'); alGuardar(); }
  }

  return (
    <form onSubmit={guardar} className="formulario-perfil-aprendiz">
      <Campo etiqueta="Temas que te interesan (separados por comas)" valor={datos.interests} alCambiar={cambiar('interests')} maxLength={420} ayuda="Hasta 10 temas. Puedes escribir cualquier tema." />
      <Campo etiqueta="¿Qué quieres lograr?" tipo="textarea" filas={3} valor={datos.goals} alCambiar={cambiar('goals')} maxLength={500}
        ayuda="Por ejemplo: «usar Excel en mi trabajo». No escribas datos personales: este texto se usa para la IA sin ellos." />
      <div className="fila-campos">
        <Campo etiqueta="Tu nivel en general" tipo="select" valor={datos.level} alCambiar={cambiar('level')} opciones={NIVELES} ayuda="El diagnóstico empieza según este nivel." />
        <Campo etiqueta="Idioma de los cursos" tipo="select" valor={datos.language} alCambiar={cambiar('language')} opciones={IDIOMAS} />
        <Campo etiqueta="Minutos por semana" tipo="number" min={15} max={3000} step={15} valor={datos.weeklyMinutes} alCambiar={cambiar('weeklyMinutes')} ayuda="Opcional. La ruta se ajusta a tu tiempo." />
      </div>
      <MensajeError error={error} />
      <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Guardando…' : 'Guardar perfil'}</button>
    </form>
  );
}

// Fase 5a (24): iniciar un diagnóstico de un interés. Si la IA falla, se ofrece declarar el nivel a mano.
function NuevoDiagnostico({ intereses, abierto, alIniciar }) {
  const [tema, setTema] = useState('');
  const [aviso, setAviso] = useState(null);
  const navegar = useNavigate();
  const { enviando, error, ejecutar } = useEnvio();
  useEffect(() => { if (!tema && intereses.length) setTema(intereses[0]); }, [intereses, tema]);

  async function iniciar(evento) {
    evento.preventDefault();
    setAviso(null);
    const respuesta = await ejecutar(() => api.post('/me/learning/diagnostics', { topic: tema.trim() }));
    if (!respuesta) return;
    if (respuesta.data.diagnostic) { alIniciar(); navegar(`/aprendiz/diagnosticos/${respuesta.data.diagnostic.id}`); } else setAviso(respuesta.data.message);
  }

  if (abierto) {
    return (
      <Aviso>Tienes un diagnóstico de «{abierto.topic}» {ESTADO_DIAGNOSTICO[abierto.status]?.texto.toLowerCase()}. <Link to={`/aprendiz/diagnosticos/${abierto.id}`}>Retomarlo</Link> o descártalo para empezar otro.</Aviso>
    );
  }
  return (
    <form onSubmit={iniciar}>
      <Campo etiqueta="Tema del diagnóstico" valor={tema} alCambiar={setTema} required minLength={2} maxLength={120} list="temas-interes"
        ayuda="Elige uno de tus intereses o escribe otro. Son 8 preguntas que se adaptan a tus respuestas." />
      <datalist id="temas-interes">{intereses.map((interes) => <option key={interes} value={interes} />)}</datalist>
      {enviando && <BarraProgreso valor={null} etiqueta="Preparando el diagnóstico" estado="La IA está preparando las preguntas y el servidor revisa sus claves…" />}
      <MensajeError error={error} />
      {(aviso || error) && (
        <Aviso tipo="info">{aviso ? `${aviso} ` : ''}También puedes <a href="#habilidades">declarar tu nivel a mano</a>; tu ruta lo usará igual.</Aviso>
      )}
      <button type="submit" className="boton" disabled={enviando || tema.trim().length < 2} aria-busy={enviando}>{enviando ? 'Preparando…' : 'Empezar el diagnóstico'}</button>
    </form>
  );
}

// Fase 5a (24): habilidades medidas o declaradas. Un nivel, nunca una nota.
function Habilidades({ habilidades, alCambiar }) {
  const [tema, setTema] = useState('');
  const [habilidad, setHabilidad] = useState('');
  const [nivel, setNivel] = useState('beginner');
  const { enviando, error, ejecutar } = useEnvio();
  const porTema = habilidades.reduce((grupos, fila) => ({ ...grupos, [fila.topic]: [...(grupos[fila.topic] || []), fila] }), {});

  async function declarar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.put('/me/learning/skills', { topic: tema.trim(), skills: [{ skill: habilidad.trim(), level: nivel }] }))) {
      setHabilidad(''); anunciar('Habilidad guardada.'); alCambiar();
    }
  }
  async function borrar(fila) {
    if (!(await confirmarAccion(`¿Quitar la habilidad «${fila.skill}» de ${fila.topic}?`))) return;
    if (await ejecutar(() => api.delete(`/me/learning/skills/${fila.id}`))) alCambiar();
  }

  return (
    <>
      {habilidades.length === 0 && <p className="tenue">Todavía no hay habilidades. Aparecen al terminar un diagnóstico o cuando las declaras.</p>}
      {Object.entries(porTema).map(([nombre, filas]) => (
        <div key={nombre} className="habilidades-tema">
          <h3>{nombre}</h3>
          <ul className="lista-habilidades">
            {filas.map((fila) => (
              <li key={fila.id}>
                <span><strong>{fila.skill}</strong> · {NIVEL_TEXTO[fila.level]}</span>
                <span className="tenue pequeno">{fila.source === 'diagnostic' ? `Según el diagnóstico${fila.score !== null ? ` (${fila.score} de 100)` : ''}` : 'Declarada por ti'}</span>
                <button type="button" className="enlace-boton pequeno" onClick={() => borrar(fila)}>Quitar <span className="solo-lector">{fila.skill}</span></button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <form onSubmit={declarar} className="fila-campos">
        <Campo etiqueta="Tema" valor={tema} alCambiar={setTema} required minLength={2} maxLength={120} />
        <Campo etiqueta="Habilidad" valor={habilidad} alCambiar={setHabilidad} required minLength={2} maxLength={80} />
        <Campo etiqueta="Tu nivel" tipo="select" valor={nivel} alCambiar={setNivel} opciones={NIVELES.slice(1)} />
        <button type="submit" className="boton secundario" disabled={enviando}>Declarar</button>
      </form>
      <MensajeError error={error} />
    </>
  );
}

// Fase 5a (25): rutas. La IA propone una ruta con cursos reales; también se puede armar a mano.
function Rutas({ rutas, intereses, alCambiar }) {
  const navegar = useNavigate();
  const [tema, setTema] = useState('');
  const [titulo, setTitulo] = useState('');
  const [aviso, setAviso] = useState(null);
  const generar = useEnvio();
  const manual = useEnvio();
  useEffect(() => { if (!tema && intereses.length) setTema(intereses[0]); }, [intereses, tema]);

  async function conIa(evento) {
    evento.preventDefault();
    setAviso(null);
    const respuesta = await generar.ejecutar(() => api.post('/me/learning/routes/generate', { topic: tema.trim() }));
    if (!respuesta) return;
    if (respuesta.data.route) navegar(`/aprendiz/rutas/${respuesta.data.route.id}`); else setAviso(respuesta.data.message);
  }
  async function aMano(evento) {
    evento.preventDefault();
    const respuesta = await manual.ejecutar(() => api.post('/me/learning/routes', { title: titulo.trim(), topic: tema.trim() }));
    if (respuesta) { alCambiar(); navegar(`/aprendiz/rutas/${respuesta.data.id}`); }
  }

  return (
    <>
      {rutas.length > 0 && (
        <ul className="lista-rutas">
          {rutas.map((ruta) => (
            <li key={ruta.id} className={`tarjeta ruta-item ${ruta.status === 'archived' ? 'archivada' : ''}`}>
              <div>
                <h3><Link to={`/aprendiz/rutas/${ruta.id}`}>{ruta.title}</Link></h3>
                <p className="tenue pequeno">{ruta.topic} · {ruta.generatedBy === 'ai' ? 'Propuesta por IA y editable' : 'Armada por ti'}{ruta.status === 'archived' ? ' · Archivada' : ''}</p>
              </div>
              <BarraProgreso valor={ruta.progress.percent} etiqueta={`Avance de ${ruta.title}`} textoValor={`${ruta.progress.done} de ${ruta.progress.total} pasos`} mostrarPorcentaje />
            </li>
          ))}
        </ul>
      )}
      <div className="rutas-crear">
        <form onSubmit={conIa}>
          <h3>Proponer con IA</h3>
          <Campo etiqueta="Tema de la ruta" valor={tema} alCambiar={setTema} required minLength={2} maxLength={120} list="temas-ruta"
            ayuda="Usa tus habilidades, objetivos y tiempo. Solo recomienda cursos que existen en el catálogo." />
          <datalist id="temas-ruta">{intereses.map((interes) => <option key={interes} value={interes} />)}</datalist>
          {generar.enviando && <BarraProgreso valor={null} etiqueta="Preparando la ruta" estado="La IA está proponiendo los pasos…" />}
          <MensajeError error={generar.error} />
          {aviso && <Aviso tipo="info">{aviso}</Aviso>}
          <button type="submit" className="boton" disabled={generar.enviando || tema.trim().length < 2} aria-busy={generar.enviando}>{generar.enviando ? 'Preparando…' : 'Proponer mi ruta'}</button>
        </form>
        <form onSubmit={aMano}>
          <h3>Armarla a mano</h3>
          <Campo etiqueta="Nombre de la ruta" valor={titulo} alCambiar={setTitulo} required minLength={3} maxLength={160} />
          <MensajeError error={manual.error} />
          <button type="submit" className="boton secundario" disabled={manual.enviando || titulo.trim().length < 3 || tema.trim().length < 2}>Crear ruta vacía</button>
        </form>
      </div>
    </>
  );
}

// Página «Mi aprendizaje»: perfil, diagnósticos, habilidades, rutas y proyectos del aprendiz. Nada de esto es una nota.
export default function AprendizAprendizaje() {
  const perfil = useDatos('/me/learning/profile');
  const diagnosticos = useDatos('/me/learning/diagnostics');
  const habilidades = useDatos('/me/learning/skills');
  const rutas = useDatos('/me/learning/routes');
  const descartar = useEnvio();

  if (perfil.cargando && !perfil.datos) return <Cargando texto="Cargando tu aprendizaje…" />;
  if (perfil.error) return <MensajeError error={perfil.error} />;
  const intereses = perfil.datos?.interests ?? [];
  const abierto = diagnosticos.datos?.find((diag) => ['in_progress', 'paused', 'postponed'].includes(diag.status));

  async function descartarDiagnostico(diag) {
    if (!(await confirmarAccion(`¿Descartar el diagnóstico de «${diag.topic}»? Se perderán sus respuestas.`))) return;
    if (await descartar.ejecutar(() => api.patch(`/me/learning/diagnostics/${diag.id}`, { status: 'abandoned' }))) diagnosticos.recargar();
  }

  return (
    <>
      <h1>Mi aprendizaje</h1>
      <p className="tenue">Tu perfil, tus diagnósticos y tus rutas son privados. Nada de esto es una calificación ni te impide aprender lo que quieras.</p>

      <section className="tarjeta" aria-labelledby="titulo-perfil-aprendiz">
        <h2 id="titulo-perfil-aprendiz">Mi perfil</h2>
        <Perfil perfil={perfil.datos} alGuardar={() => { perfil.recargar(); rutas.recargar(); }} />
      </section>

      <section className="tarjeta" aria-labelledby="titulo-diagnosticos">
        <h2 id="titulo-diagnosticos">Diagnóstico</h2>
        <NuevoDiagnostico intereses={intereses} abierto={abierto} alIniciar={diagnosticos.recargar} />
        <MensajeError error={diagnosticos.error || descartar.error} />
        {diagnosticos.datos?.length > 0 && (
          <>
            <h3>Historial</h3>
            <ul className="lista-diagnosticos">
              {diagnosticos.datos.map((diag) => (
                <li key={diag.id}>
                  <span><Link to={`/aprendiz/diagnosticos/${diag.id}`}>{diag.topic}</Link> <span className={`insignia ${ESTADO_DIAGNOSTICO[diag.status]?.clase}`}>{ESTADO_DIAGNOSTICO[diag.status]?.texto}</span></span>
                  <span className="tenue pequeno">{diag.answered} de {diag.maxQuestions} preguntas · {fechaHora(diag.completedAt || diag.startedAt)}</span>
                  {diag.status !== 'completed' && <button type="button" className="enlace-boton pequeno" onClick={() => descartarDiagnostico(diag)}>Descartar <span className="solo-lector">{diag.topic}</span></button>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="tarjeta" id="habilidades" aria-labelledby="titulo-habilidades">
        <h2 id="titulo-habilidades">Mis habilidades</h2>
        <MensajeError error={habilidades.error} />
        {habilidades.datos && <Habilidades habilidades={habilidades.datos} alCambiar={habilidades.recargar} />}
      </section>

      <section className="tarjeta" id="rutas" aria-labelledby="titulo-rutas">
        <h2 id="titulo-rutas">Mis rutas</h2>
        <MensajeError error={rutas.error} />
        {rutas.datos?.length === 0 && <EstadoVacio titulo="Todavía no tienes rutas" ilustracion="libro" detalle="Pídele una a la IA o arma la tuya paso a paso." />}
        {rutas.datos && <Rutas rutas={rutas.datos} intereses={intereses} alCambiar={rutas.recargar} />}
      </section>

      <section className="tarjeta" id="proyectos" aria-labelledby="titulo-proyectos">
        <h2 id="titulo-proyectos">Mis proyectos</h2>
        <ProyectosAprendiz intereses={intereses} />
      </section>
    </>
  );
}
