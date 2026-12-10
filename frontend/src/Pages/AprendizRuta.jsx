import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { anunciar } from '../Componentes/Anunciador.jsx';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';
import { ESTADO_PASO, TIPO_PASO } from '../utils/aprendizaje.js';

const TIPOS_PROPIOS = ['custom', 'lesson', 'exercise', 'project', 'assessment'].map((valor) => ({ valor, texto: TIPO_PASO[valor] }));

// Enlace real de un curso de la ruta: el curso si ya estás matriculado; si no, su ficha del catálogo.
function EnlaceCurso({ curso }) {
  if (curso.enrolled) return <Link to={`/aprendiz/cursos/${curso.id}`}>Ir al curso «{curso.title}»</Link>;
  if (curso.listingId) return <Link to={`/catalogo/${curso.listingId}`}>Ver «{curso.title}» en el catálogo</Link>;
  return <span className="tenue">«{curso.title}» ya no está publicado en el catálogo.</span>;
}

// Formulario para editar o agregar un paso.
function FormularioPaso({ inicial, conTipo, alGuardar, alCancelar, textoBoton }) {
  const [datos, setDatos] = useState({ kind: inicial?.kind ?? 'custom', title: inicial?.title ?? '', detail: inicial?.detail ?? '', minutes: inicial?.minutes ? String(inicial.minutes) : '' });
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));
  function enviar(evento) {
    evento.preventDefault();
    alGuardar({ ...(conTipo ? { kind: datos.kind } : {}), title: datos.title.trim(), detail: datos.detail.trim() || null, minutes: datos.minutes ? Number(datos.minutes) : null });
  }
  return (
    <form onSubmit={enviar} className="formulario-paso">
      {conTipo && <Campo etiqueta="Tipo" tipo="select" valor={datos.kind} alCambiar={cambiar('kind')} opciones={TIPOS_PROPIOS} />}
      <Campo etiqueta="Qué hacer" valor={datos.title} alCambiar={cambiar('title')} required minLength={3} maxLength={200} />
      <Campo etiqueta="Detalle (opcional)" tipo="textarea" filas={2} valor={datos.detail} alCambiar={cambiar('detail')} maxLength={800} />
      <Campo etiqueta="Minutos (opcional)" tipo="number" min={5} max={600} step={5} valor={datos.minutes} alCambiar={cambiar('minutes')} />
      <div className="acciones">
        <button type="submit" className="boton" disabled={datos.title.trim().length < 3}>{textoBoton}</button>
        {alCancelar && <button type="button" className="boton secundario" onClick={alCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}

// Un paso de la ruta con sus acciones: hecho, saltar, editar, mover y quitar.
function Paso({ paso, primero, ultimo, alCambiar, alMover, alBorrar }) {
  const [editando, setEditando] = useState(false);
  return (
    <li className={`paso-ruta ${paso.status}`}>
      <div className="paso-cabecera">
        <span className="paso-numero" aria-hidden="true">{paso.position}</span>
        <div>
          <p className="paso-tipo pequeno">
            {TIPO_PASO[paso.kind]}{paso.minutes ? ` · ${paso.minutes} min` : ''}
            {paso.aiGenerated && <span className="chip-ia">Sugerido por IA</span>}
            {paso.status !== 'pending' && <span className={`insignia ${paso.status === 'done' ? 'active' : 'disabled'}`}>{ESTADO_PASO[paso.status]}</span>}
          </p>
          {!editando && <h3>{paso.title}</h3>}
          {!editando && paso.detail && <p>{paso.detail}</p>}
          {!editando && paso.course && <p><EnlaceCurso curso={paso.course} /></p>}
        </div>
      </div>
      {editando ? (
        <FormularioPaso inicial={paso} textoBoton="Guardar paso" alCancelar={() => setEditando(false)}
          alGuardar={async (datos) => { if (await alCambiar(paso, datos)) setEditando(false); }} />
      ) : (
        <div className="acciones paso-acciones">
          {paso.status !== 'done'
            ? <button type="button" className="boton pequeno" onClick={() => alCambiar(paso, { status: 'done' })}>Marcar como hecho <span className="solo-lector">: {paso.title}</span></button>
            : <button type="button" className="boton secundario pequeno" onClick={() => alCambiar(paso, { status: 'pending' })}>Volver a pendiente <span className="solo-lector">: {paso.title}</span></button>}
          {paso.status === 'pending' && <button type="button" className="enlace-boton pequeno" onClick={() => alCambiar(paso, { status: 'skipped' })}>Saltar <span className="solo-lector">{paso.title}</span></button>}
          <button type="button" className="enlace-boton pequeno" onClick={() => setEditando(true)}>Editar <span className="solo-lector">{paso.title}</span></button>
          <button type="button" className="enlace-boton pequeno" disabled={primero} onClick={() => alMover(paso, -1)}>Subir <span className="solo-lector">{paso.title}</span></button>
          <button type="button" className="enlace-boton pequeno" disabled={ultimo} onClick={() => alMover(paso, 1)}>Bajar <span className="solo-lector">{paso.title}</span></button>
          <button type="button" className="enlace-boton pequeno peligro" onClick={() => alBorrar(paso)}>Quitar <span className="solo-lector">{paso.title}</span></button>
        </div>
      )}
    </li>
  );
}

// Página de una ruta: editable, con progreso real y adaptación según el avance.
export default function AprendizRuta() {
  const { id } = useParams();
  const navegar = useNavigate();
  const ruta = useDatos(`/me/learning/routes/${id}`);
  const [local, setLocal] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [agregando, setAgregando] = useState(false);
  const accion = useEnvio();
  const adaptar = useEnvio();
  const datos = local ?? ruta.datos;

  // Cada cambio devuelve la ruta completa: se muestra tal como quedó en el servidor.
  async function aplicar(peticion, mensaje) {
    const respuesta = await accion.ejecutar(peticion);
    if (!respuesta) return false;
    setLocal(respuesta.data);
    if (mensaje) anunciar(mensaje);
    return true;
  }
  const cambiarPaso = (paso, cambios) => aplicar(() => api.patch(`/me/learning/routes/${id}/steps/${paso.id}`, cambios),
    cambios.status === 'done' ? 'Paso marcado como hecho.' : 'Paso actualizado.');
  async function mover(paso, delta) {
    const orden = datos.steps.map((item) => item.id);
    const indice = orden.indexOf(paso.id);
    [orden[indice], orden[indice + delta]] = [orden[indice + delta], orden[indice]];
    await aplicar(() => api.put(`/me/learning/routes/${id}/order`, { order: orden }), delta < 0 ? 'Paso movido hacia arriba.' : 'Paso movido hacia abajo.');
  }
  async function borrarPaso(paso) {
    if (await confirmarAccion(`¿Quitar el paso «${paso.title}»?`)) await aplicar(() => api.delete(`/me/learning/routes/${id}/steps/${paso.id}`), 'Paso quitado.');
  }
  async function adaptarRuta() {
    if (!(await confirmarAccion('Se conservan los pasos hechos, saltados y los que escribiste tú; los pendientes sugeridos por la IA se reemplazan. ¿Continuar?'))) return;
    setAviso(null);
    const respuesta = await adaptar.ejecutar(() => api.post(`/me/learning/routes/${id}/adapt`));
    if (!respuesta) return;
    setLocal(respuesta.data.route);
    if (respuesta.data.status !== 'completed') setAviso(respuesta.data.message); else anunciar('Ruta adaptada a tu avance.');
  }
  async function borrarRuta() {
    if (!(await confirmarAccion(`¿Borrar la ruta «${datos.title}» y todos sus pasos?`))) return;
    if (await accion.ejecutar(() => api.delete(`/me/learning/routes/${id}`))) navegar('/aprendiz/aprendizaje#rutas');
  }

  if (ruta.cargando && !datos) return <Cargando texto="Cargando la ruta…" />;
  if (ruta.error) return <MensajeError error={ruta.error} />;
  const activa = datos.status === 'active';

  return (
    <>
      <p><Link to="/aprendiz/aprendizaje#rutas">← Mis rutas</Link></p>
      <h1>{datos.title}</h1>
      <p className="tenue">
        {datos.topic} · {datos.generatedBy === 'ai' ? 'Propuesta por IA: revisa y edita lo que quieras.' : 'Armada por ti.'}
        {' '}Los cursos enlazados existen en el catálogo; lo marcado «Sugerido por IA» son ideas de la IA.
      </p>
      <BarraProgreso valor={datos.progress.percent} etiqueta="Avance de la ruta" textoValor={`${datos.progress.done} de ${datos.progress.total} pasos hechos (los saltados no cuentan)`} mostrarPorcentaje />
      <MensajeError error={accion.error || adaptar.error} />
      {aviso && <Aviso>{aviso}</Aviso>}
      {adaptar.enviando && <BarraProgreso valor={null} etiqueta="Adaptando la ruta" estado="La IA está revisando tu avance…" />}

      <div className="acciones">
        {activa && <button type="button" className="boton" disabled={adaptar.enviando} onClick={adaptarRuta}>Adaptar según mi avance</button>}
        <button type="button" className="boton secundario" disabled={accion.enviando}
          onClick={() => aplicar(() => api.patch(`/me/learning/routes/${id}`, { status: activa ? 'archived' : 'active' }), activa ? 'Ruta archivada.' : 'Ruta activa de nuevo.')}>
          {activa ? 'Archivar' : 'Reactivar'}
        </button>
        <button type="button" className="enlace-boton peligro" onClick={borrarRuta}>Borrar la ruta</button>
      </div>

      {datos.steps.length === 0 && <p className="tenue">Esta ruta no tiene pasos todavía. Agrega el primero.</p>}
      <ol className="lista-pasos-ruta">
        {datos.steps.map((paso, indice) => (
          <Paso key={paso.id} paso={paso} primero={indice === 0} ultimo={indice === datos.steps.length - 1}
            alCambiar={cambiarPaso} alMover={mover} alBorrar={borrarPaso} />
        ))}
      </ol>

      <section className="tarjeta" aria-labelledby="titulo-agregar-paso">
        <h2 id="titulo-agregar-paso">Agregar un paso</h2>
        {agregando ? (
          <FormularioPaso conTipo textoBoton="Agregar paso" alCancelar={() => setAgregando(false)}
            alGuardar={async (cuerpo) => { if (await aplicar(() => api.post(`/me/learning/routes/${id}/steps`, cuerpo), 'Paso agregado.')) setAgregando(false); }} />
        ) : <button type="button" className="boton secundario" onClick={() => setAgregando(true)}>Agregar un paso propio</button>}
      </section>
    </>
  );
}
