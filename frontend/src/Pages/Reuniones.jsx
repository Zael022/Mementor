import { useState } from 'react';
import { Link } from 'react-router-dom';
import ApunteClase from '../Componentes/ApunteClase.jsx';
import Campo from '../Componentes/Campo.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, Insignia, MensajeError } from '../Componentes/Estados.jsx';
import { useEntrarClase } from '../Componentes/ClasesEnVivo.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEstadoClase } from '../hooks/useEstadoClase.js';
import { fechaHora } from '../utils/fechas.js';
import { MODALIDADES } from '../utils/mapas.js';

const FILTROS = [['all', 'Todas'], ['upcoming', 'Próximas'], ['past', 'Pasadas']];

// Una reunión del historial: datos, entrada (si está abierta), grabación y apunte privado.
function Reunion({ sesion, gestiona, alCambiar }) {
  const { entrar, enviando, error } = useEntrarClase(sesion, alCambiar);
  const { estado, puedeEntrar } = useEstadoClase(sesion);
  const propia = sesion.videoProvider === 'livekit';
  return (
    <li className="tarjeta reunion">
      <div className="tarjeta-cabecera">
        <div>
          <span className="pildora">{sesion.courseTitle}</span>
          <h2 className="h3">{sesion.title} <Insignia estado={estado} /></h2>
          <ul className="meta">
            <li>{fechaHora(sesion.startsAt)}</li>
            <li>{sesion.durationMinutes} min</li>
            {sesion.modality !== 'virtual' && <li>{MODALIDADES[sesion.modality]}</li>}
            {propia && <li>Sala de MENTOR</li>}
            {gestiona ? <li>{sesion.attendanceCount} asistencia(s)</li> : sesion.attended && <li className="texto-exito">Asististe</li>}
            {sesion.hasNote && <li>Con tus apuntes</li>}
          </ul>
        </div>
      </div>
      <div className="acciones">
        {puedeEntrar && sesion.modality !== 'in_person' && (
          <button type="button" className="boton" disabled={enviando} onClick={entrar}>{propia ? 'Entrar a la sala' : 'Entrar a la clase'}</button>
        )}
        {sesion.recordingUrl && <a className="boton secundario" href={sesion.recordingUrl} target="_blank" rel="noopener noreferrer">Ver grabación <span className="solo-lector">de {sesion.title}</span></a>}
      </div>
      <MensajeError error={error} />
      <Desplegable etiqueta={sesion.hasNote ? 'Ver mis apuntes' : 'Tomar apuntes'}>
        <ApunteClase sesionId={sesion.id} alCambiar={alCambiar} filas={5} />
      </Desplegable>
    </li>
  );
}

// Fase 6 (20): historial de reuniones de mis cursos, con filtros y mis apuntes privados.
export default function Reuniones() {
  const [filtro, setFiltro] = useState({ when: 'all', courseId: '', q: '', withNotes: false });
  const consulta = new URLSearchParams({ when: filtro.when, ...(filtro.courseId ? { courseId: filtro.courseId } : {}), ...(filtro.q.trim() ? { q: filtro.q.trim() } : {}), ...(filtro.withNotes ? { withNotes: 'true' } : {}) });
  const reuniones = useDatos(`/me/meetings?${consulta}`);
  const datos = reuniones.datos;
  const gestiona = datos?.videoAvailable !== undefined;
  const cambiar = (campo) => (valor) => setFiltro((previo) => ({ ...previo, [campo]: valor }));

  return (
    <>
      <h1>Reuniones</h1>
      <p className="tenue">Las clases en vivo de tus cursos, con su grabación cuando la hay y tus apuntes, que solo ves tú.</p>
      <div className="tarjeta filtros-reuniones">
        <fieldset className="sin-borde">
          <legend className="solo-lector">Qué reuniones mostrar</legend>
          <div className="segmentos">
            {FILTROS.map(([valor, texto]) => (
              <label key={valor}><input type="radio" name="cuando-reuniones" value={valor} checked={filtro.when === valor} onChange={() => cambiar('when')(valor)} />{texto}</label>
            ))}
          </div>
        </fieldset>
        <div className="fila-formulario">
          <Campo etiqueta="Curso" tipo="select" valor={filtro.courseId} alCambiar={cambiar('courseId')}
            opciones={[{ valor: '', texto: 'Todos mis cursos' }, ...(datos?.courses ?? []).map((curso) => ({ valor: String(curso.id), texto: curso.title }))]} />
          <Campo etiqueta="Buscar" tipo="search" valor={filtro.q} alCambiar={cambiar('q')} maxLength={100} />
        </div>
        <label className="casilla"><input type="checkbox" checked={filtro.withNotes} onChange={(evento) => cambiar('withNotes')(evento.target.checked)} /> Solo las que tienen mis apuntes</label>
      </div>
      {gestiona && !datos.videoAvailable && <p className="tenue pequeno">Las clases usan el enlace externo (Meet, Zoom…). La sala de video de MENTOR se activa desde la plataforma cuando está configurada.</p>}

      <MensajeError error={reuniones.error} />
      {reuniones.cargando && !datos && <Cargando texto="Cargando reuniones…" />}
      {datos?.sessions.length === 0 && (
        <EstadoVacio ilustracion="calendario" titulo="No hay reuniones con estos filtros"
          detalle={datos.courses.length === 0 ? 'Cuando tengas cursos con clases en vivo, aparecerán aquí.' : 'Prueba con otro filtro o curso.'} />
      )}
      {datos?.sessions.length > 0 && (
        <>
          <p className="tenue pequeno" role="status">{datos.sessions.length} reunion{datos.sessions.length === 1 ? '' : 'es'}.</p>
          <ul className="lista-reuniones">
            {datos.sessions.map((sesion) => <Reunion key={sesion.id} sesion={sesion} gestiona={gestiona} alCambiar={reuniones.recargar} />)}
          </ul>
        </>
      )}
      {gestiona && <p className="tenue pequeno">Para programar o cancelar clases, ve a la pestaña «Clases en vivo» de cada curso. <Link to="/calendario">Ver el calendario</Link>.</p>}
    </>
  );
}
