import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { anunciar } from '../Componentes/Anunciador.jsx';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { ESTADO_PROYECTO } from '../Componentes/ProyectosAprendiz.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

const editableDe = (proyecto) => ({
  title: proyecto.title, brief: proyecto.brief, deliverable: proyecto.deliverable ?? '',
  milestones: proyecto.milestones.map((hito) => ({ ...hito, detail: hito.detail ?? '' })),
});

// Fase 5b (48): un proyecto práctico con hitos que se marcan a mano; se puede editar, archivar o sumar a una ruta.
export default function AprendizProyecto() {
  const { id } = useParams();
  const navegar = useNavigate();
  const proyecto = useDatos(`/me/projects/${id}`);
  const rutas = useDatos('/me/learning/routes');
  const [editando, setEditando] = useState(null);
  const [rutaId, setRutaId] = useState('');
  const accion = useEnvio();

  useEffect(() => { if (!proyecto.datos) setEditando(null); }, [proyecto.datos]);
  if (proyecto.cargando && !proyecto.datos) return <Cargando texto="Cargando el proyecto…" />;
  if (proyecto.error) return <MensajeError error={proyecto.error} />;
  const datos = proyecto.datos;
  const estado = ESTADO_PROYECTO[datos.status];
  const activas = (rutas.datos ?? []).filter((ruta) => ruta.status === 'active');

  async function hacer(llamada, mensaje) {
    const respuesta = await accion.ejecutar(llamada);
    if (respuesta) { if (mensaje) anunciar(mensaje); proyecto.recargar(); }
    return respuesta;
  }
  const marcar = (indice, hecho) => hacer(() => api.put(`/me/projects/${id}/milestones/${indice}`, { done: hecho }), hecho ? 'Hito marcado como hecho.' : 'Hito pendiente otra vez.');
  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = {
      title: editando.title.trim(), brief: editando.brief.trim(), deliverable: editando.deliverable.trim() || null,
      milestones: editando.milestones.filter((hito) => hito.title.trim()).map((hito) => ({ title: hito.title.trim(), detail: hito.detail.trim() || null, done: Boolean(hito.done) })),
    };
    if (await hacer(() => api.patch(`/me/projects/${id}`, cuerpo), 'Proyecto guardado.')) setEditando(null);
  }
  async function borrar() {
    if (!await confirmarAccion('¿Borrar este proyecto? No se puede deshacer.')) return;
    if (await accion.ejecutar(() => api.delete(`/me/projects/${id}`))) navegar('/aprendiz/aprendizaje#proyectos');
  }
  const cambiarHito = (indice, cambios) => setEditando((previo) => ({ ...previo, milestones: previo.milestones.map((hito, posicion) => (posicion === indice ? { ...hito, ...cambios } : hito)) }));

  return (
    <>
      <p><Link to="/aprendiz/aprendizaje#proyectos">← Mis proyectos</Link></p>
      <h1>{datos.title}</h1>
      <p className="tenue">{datos.topic}{datos.aiGenerated && <> · <span className="chip-ia">Propuesto por IA</span></>} · <span className={`insignia ${estado?.clase}`}>{estado?.texto}</span></p>
      <BarraProgreso valor={datos.progress.percent} etiqueta="Avance del proyecto" textoValor={`${datos.progress.done} de ${datos.progress.total} hitos`} mostrarPorcentaje />
      <MensajeError error={accion.error} />

      {!editando ? (
        <>
          <section className="tarjeta">
            <h2>De qué se trata</h2>
            <p>{datos.brief}</p>
            {datos.deliverable && <p><strong>Qué entregas al final:</strong> {datos.deliverable}</p>}
          </section>
          <section className="tarjeta" aria-labelledby="titulo-hitos">
            <h2 id="titulo-hitos">Hitos</h2>
            {datos.milestones.length === 0 && <p className="tenue">Este proyecto todavía no tiene hitos. Edítalo para agregarlos.</p>}
            <ol className="hitos-proyecto">
              {datos.milestones.map((hito, indice) => (
                <li key={indice} className={hito.done ? 'hecho' : ''}>
                  <label className="casilla">
                    <input type="checkbox" checked={hito.done} disabled={accion.enviando || datos.status === 'archived'} onChange={(evento) => marcar(indice, evento.target.checked)} />
                    <span><strong>{hito.title}</strong>{hito.detail && <span className="tenue"><br />{hito.detail}</span>}</span>
                  </label>
                </li>
              ))}
            </ol>
          </section>
          <section className="tarjeta">
            <h2>Opciones</h2>
            {datos.routeId
              ? <p>Este proyecto ya es un paso de una de tus rutas. <Link to={`/aprendiz/rutas/${datos.routeId}`}>Ver la ruta</Link></p>
              : activas.length > 0 && (
                <div className="fila-formulario">
                  <Campo etiqueta="Sumar a una ruta" tipo="select" valor={rutaId} alCambiar={setRutaId}
                    opciones={[{ valor: '', texto: 'Elige una ruta' }, ...activas.map((ruta) => ({ valor: String(ruta.id), texto: ruta.title }))]} />
                  <button type="button" className="boton secundario" disabled={!rutaId || accion.enviando}
                    onClick={() => hacer(() => api.post(`/me/projects/${id}/route`, { routeId: Number(rutaId) }), 'Proyecto sumado a tu ruta.')}>Sumar a la ruta</button>
                </div>
              )}
            <div className="acciones">
              <button type="button" className="boton secundario" onClick={() => setEditando(editableDe(datos))}>Editar</button>
              {datos.status !== 'archived'
                ? <button type="button" className="boton secundario" onClick={() => hacer(() => api.patch(`/me/projects/${id}`, { status: 'archived' }), 'Proyecto archivado.')}>Archivar</button>
                : <button type="button" className="boton secundario" onClick={() => hacer(() => api.patch(`/me/projects/${id}`, { status: 'active' }), 'Proyecto activo otra vez.')}>Reactivar</button>}
              <button type="button" className="enlace-boton peligro" onClick={borrar}>Borrar el proyecto</button>
            </div>
          </section>
        </>
      ) : (
        <form className="tarjeta" onSubmit={guardar}>
          <h2>Editar el proyecto</h2>
          <Campo etiqueta="Título" valor={editando.title} alCambiar={(valor) => setEditando({ ...editando, title: valor })} required minLength={3} maxLength={160} />
          <Campo etiqueta="De qué se trata" tipo="textarea" filas={4} valor={editando.brief} alCambiar={(valor) => setEditando({ ...editando, brief: valor })} required minLength={10} maxLength={2000} />
          <Campo etiqueta="Qué entregas al final (opcional)" valor={editando.deliverable} alCambiar={(valor) => setEditando({ ...editando, deliverable: valor })} maxLength={500} />
          <fieldset>
            <legend>Hitos</legend>
            {editando.milestones.map((hito, indice) => (
              <div key={indice} className="hito-editor">
                <Campo etiqueta={`Hito ${indice + 1}`} valor={hito.title} alCambiar={(valor) => cambiarHito(indice, { title: valor })} maxLength={200} />
                <Campo etiqueta={`Detalle del hito ${indice + 1} (opcional)`} valor={hito.detail} alCambiar={(valor) => cambiarHito(indice, { detail: valor })} maxLength={600} />
                <button type="button" className="enlace-boton peligro" onClick={() => setEditando({ ...editando, milestones: editando.milestones.filter((_, posicion) => posicion !== indice) })}>Quitar hito {indice + 1}</button>
              </div>
            ))}
            {editando.milestones.length < 15 && <button type="button" className="enlace-boton" onClick={() => setEditando({ ...editando, milestones: [...editando.milestones, { title: '', detail: '', done: false }] })}>Agregar hito</button>}
          </fieldset>
          <div className="acciones">
            <button type="submit" className="boton" disabled={accion.enviando}>Guardar</button>
            <button type="button" className="boton secundario" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}
    </>
  );
}
