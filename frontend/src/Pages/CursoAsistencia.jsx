import { nombreVisible } from '../utils/nombres.js';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { DetalleAsistencia, ESTADO_ASISTENCIA, ESTADO_JUSTIFICACION, ResumenAsistencia, diaLegible, rutaComprobante } from '../Componentes/AsistenciaComun.jsx';
import Campo from '../Componentes/Campo.jsx';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { diaLocal } from '../utils/busqueda.js';
import { fechaHora } from '../utils/fechas.js';

const OPCIONES = ['present', 'late', 'absent'];
// Atajos de teclado: P presente (asistencia), T tardía, A ausencia.
const TECLAS = { p: 'present', t: 'late', a: 'absent' };

// Pase de lista: tres botones por estudiante, «Marcar todos presentes», sugerencias desde el enlace y teclado.
function PaseDeLista({ cursoId, sesiones }) {
  const [clase, setClase] = useState(sesiones[0] ? `s:${sesiones[0].id}` : `d:${diaLocal()}`);
  const [fecha, setFecha] = useState(diaLocal());
  const consulta = clase.startsWith('s:') ? `sessionId=${clase.slice(2)}` : `date=${fecha}`;
  const lista = useDatos(`/courses/${cursoId}/attendance/roll?${consulta}`);
  const [marcas, setMarcas] = useState({});
  const [guardado, setGuardado] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();
  const filas = useRef([]);

  // Al cargar: lo ya guardado; si no hay nada, la sugerencia (que el docente revisa antes de guardar).
  useEffect(() => {
    if (!lista.datos) return;
    setMarcas(Object.fromEntries(lista.datos.students.map((estudiante) => {
      const base = estudiante.record || estudiante.suggestion || null;
      return [estudiante.id, base ? { status: base.status, lateMinutes: base.lateMinutes ?? '', note: base.note || '' } : { status: '', lateMinutes: '', note: '' }];
    })));
    setGuardado(false);
  }, [lista.datos]);

  const marcar = (id, cambios) => { setGuardado(false); setMarcas((previas) => ({ ...previas, [id]: { ...previas[id], ...cambios } })); };
  const todosPresentes = () => { setGuardado(false); setMarcas((previas) => Object.fromEntries(Object.entries(previas).map(([id, valor]) => [id, { ...valor, status: 'present', lateMinutes: '' }]))); };

  function teclado(evento, indice, id) {
    const tecla = evento.key.toLowerCase();
    if (TECLAS[tecla] && !['INPUT', 'TEXTAREA'].includes(evento.target.tagName)) {
      evento.preventDefault();
      marcar(id, { status: TECLAS[tecla] });
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      if (['INPUT', 'TEXTAREA'].includes(evento.target.tagName)) return;
      evento.preventDefault();
      filas.current[indice + (evento.key === 'ArrowDown' ? 1 : -1)]?.focus();
    } else if ((evento.key === 'ArrowRight' || evento.key === 'ArrowLeft') && evento.target.dataset.estado) {
      evento.preventDefault();
      const actual = OPCIONES.indexOf(marcas[id]?.status);
      const siguiente = OPCIONES[(actual + (evento.key === 'ArrowRight' ? 1 : OPCIONES.length - 1)) % OPCIONES.length] || 'present';
      marcar(id, { status: siguiente });
      evento.currentTarget.querySelector(`[data-estado="${siguiente}"]`)?.focus();
    }
  }

  async function guardar() {
    const entries = Object.entries(marcas).filter(([, valor]) => valor.status).map(([studentId, valor]) => ({
      studentId: Number(studentId), status: valor.status,
      ...(valor.status === 'late' && valor.lateMinutes ? { lateMinutes: Number(valor.lateMinutes) } : {}),
      ...(valor.note ? { note: valor.note } : {}),
    }));
    const cuerpo = clase.startsWith('s:') ? { sessionId: Number(clase.slice(2)), entries } : { date: fecha, entries };
    if (await ejecutar(() => api.put(`/courses/${cursoId}/attendance/roll`, cuerpo))) { setGuardado(true); lista.recargar(); }
  }

  const sinMarcar = Object.values(marcas).filter((valor) => !valor.status).length;
  const datos = lista.datos;

  return (
    <section className="tarjeta" aria-labelledby="titulo-lista">
      <h2 id="titulo-lista">Pasar lista</h2>
      <div className="fila-formulario">
        <Campo etiqueta="Clase" tipo="select" valor={clase} alCambiar={setClase}
          opciones={[...sesiones.map((sesion) => ({ valor: `s:${sesion.id}`, texto: `${sesion.title} · ${fechaHora(sesion.startsAt)}` })), { valor: `d:${fecha}`, texto: 'Otra fecha (sin clase programada)' }]} />
        {clase.startsWith('d:') && <Campo etiqueta="Fecha" tipo="date" valor={fecha} alCambiar={(valor) => { setFecha(valor); setClase(`d:${valor}`); }} />}
      </div>
      <MensajeError error={lista.error} />
      {lista.cargando && !datos && <Cargando texto="Cargando la lista…" forma="lista" />}
      {datos && (
        <>
          <p className="tenue pequeno">
            Clase del {diaLegible(datos.classDate)}. {datos.takenAt ? `Lista pasada ${fechaHora(datos.takenAt)}${datos.updatedAt && datos.updatedAt !== datos.takenAt ? `, editada ${fechaHora(datos.updatedAt)}` : ''}.` : 'Todavía no se ha pasado lista.'}
            {datos.session && !datos.takenAt && ` La sugerencia viene de quién abrió el enlace (tarde después de ${datos.toleranceMinutes} min): revísala antes de guardar.`}
          </p>
          <p className="tenue pequeno">Teclado: flechas arriba y abajo para cambiar de estudiante; P asistencia, T tardía y A ausencia.</p>
          {datos.students.length === 0 && <p className="tenue">No hay estudiantes matriculados.</p>}
          {datos.students.length > 0 && <button type="button" className="boton secundario" onClick={todosPresentes}>Marcar todos presentes</button>}
          <ul className="pase-lista">
            {datos.students.map((estudiante, indice) => {
              const marca = marcas[estudiante.id] || {};
              return (
                <li key={estudiante.id} ref={(elemento) => { filas.current[indice] = elemento; }} tabIndex={0}
                  aria-label={`${nombreVisible(estudiante.displayName, estudiante.email)}: ${marca.status ? ESTADO_ASISTENCIA[marca.status].texto : 'sin marcar'}`}
                  onKeyDown={(evento) => teclado(evento, indice, estudiante.id)}>
                  <span className="pase-nombre">{nombreVisible(estudiante.displayName, estudiante.email)}</span>
                  <div className="pase-opciones" role="radiogroup" aria-label={`Asistencia de ${nombreVisible(estudiante.displayName, estudiante.email)}`}>
                    {OPCIONES.map((opcion) => (
                      <button key={opcion} type="button" role="radio" aria-checked={marca.status === opcion} data-estado={opcion}
                        tabIndex={marca.status === opcion || (!marca.status && opcion === 'present') ? 0 : -1}
                        className={`pase-opcion ${opcion} ${marca.status === opcion ? 'activa' : ''}`} onClick={() => marcar(estudiante.id, { status: opcion })}>
                        {ESTADO_ASISTENCIA[opcion].texto}
                      </button>
                    ))}
                  </div>
                  {marca.status === 'late' && (
                    <label className="pase-minutos">Minutos de atraso
                      <input type="number" min={1} max={600} value={marca.lateMinutes} onChange={(evento) => marcar(estudiante.id, { lateMinutes: evento.target.value })} />
                    </label>
                  )}
                  <label className="pase-nota">Nota (opcional)
                    <input type="text" maxLength={300} value={marca.note || ''} onChange={(evento) => marcar(estudiante.id, { note: evento.target.value })} />
                  </label>
                </li>
              );
            })}
          </ul>
          {datos.students.length > 0 && (
            <div className="fila-formulario">
              <button type="button" className="boton" onClick={guardar} disabled={enviando} aria-busy={enviando}>{enviando ? 'Guardando…' : 'Guardar lista'}</button>
              {sinMarcar > 0 && <span className="tenue pequeno">{sinMarcar} sin marcar (no se guardan).</span>}
            </div>
          )}
          {guardado && <Aviso tipo="exito">Lista guardada.</Aviso>}
          <MensajeError error={error} />
        </>
      )}
    </section>
  );
}

// Una justificación por revisar: motivo, comprobante visible y decisión (el rechazo exige motivo).
function Revision({ item, alDecidir }) {
  const [motivo, setMotivo] = useState('');
  const [ver, setVer] = useState(false);
  const { enviando, error, ejecutar } = useEnvio();
  const decidir = async (decision) => {
    if (await ejecutar(() => api.post(`/justifications/${item.id}/review`, decision === 'reject' ? { decision, reason: motivo } : { decision }))) alDecidir();
  };
  const esImagen = /\.(png|jpe?g)$/i.test(item.fileName || '');
  return (
    <li className="tarjeta revision-justificacion">
      <h3>{nombreVisible(item.studentName)} · clase del {diaLegible(item.record.classDate)}</h3>
      <ul className="meta">
        <li>Registrada como {ESTADO_ASISTENCIA[item.record.status].texto.toLowerCase()}{item.record.lateMinutes ? ` (${item.record.lateMinutes} min)` : ''}</li>
        <li>Enviada {fechaHora(item.submittedAt)}</li>
        <li className={`estado-justificacion ${item.status}`}>{ESTADO_JUSTIFICACION[item.status]}</li>
        {item.reviewedAt && <li>Revisada {fechaHora(item.reviewedAt)}{item.reviewer ? ` por ${item.reviewer}` : ''}</li>}
      </ul>
      <p><strong>Motivo del estudiante:</strong> {item.reason}</p>
      {item.rejectionReason && <p className="motivo-rechazo">Motivo del rechazo: {item.rejectionReason}</p>}
      {item.hasFile && (
        <>
          <button type="button" className="boton-texto" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? 'Ocultar comprobante' : 'Ver comprobante aquí'}</button>
          {ver && (esImagen
            ? <img className="comprobante" src={rutaComprobante(item.id)} alt={`Comprobante de ${nombreVisible(item.studentName)}`} />
            : <iframe className="comprobante" src={rutaComprobante(item.id)} title={`Comprobante de ${nombreVisible(item.studentName)}`} />)}
        </>
      )}
      {item.status === 'pending' && (
        <div className="decision">
          <Campo etiqueta="Motivo del rechazo (obligatorio para rechazar)" tipo="textarea" filas={2} valor={motivo} alCambiar={setMotivo} maxLength={500} />
          <div className="fila-formulario">
            <button type="button" className="boton" disabled={enviando} onClick={() => decidir('accept')}>Aceptar</button>
            <button type="button" className="boton peligro" disabled={enviando || motivo.trim().length < 5} onClick={() => decidir('reject')}>Rechazar</button>
          </div>
          <MensajeError error={error} />
        </div>
      )}
    </li>
  );
}

function Bandeja({ cursoId }) {
  const [estado, setEstado] = useState('pending');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const consulta = new URLSearchParams(Object.entries({ status: estado, from: desde, to: hasta }).filter(([, valor]) => valor));
  const bandeja = useDatos(`/courses/${cursoId}/justifications?${consulta}`);
  return (
    <section className="tarjeta" aria-labelledby="titulo-bandeja">
      <h2 id="titulo-bandeja">Justificaciones por revisar</h2>
      <div className="fila-formulario">
        <Campo etiqueta="Estado" tipo="select" valor={estado} alCambiar={setEstado}
          opciones={[{ valor: 'pending', texto: 'En revisión' }, { valor: 'accepted', texto: 'Aceptadas' }, { valor: 'rejected', texto: 'Rechazadas' }, { valor: '', texto: 'Todas' }]} />
        <Campo etiqueta="Clases desde" tipo="date" valor={desde} alCambiar={setDesde} />
        <Campo etiqueta="Hasta" tipo="date" valor={hasta} alCambiar={setHasta} />
      </div>
      <MensajeError error={bandeja.error} />
      {bandeja.cargando && !bandeja.datos && <Cargando forma="lista" />}
      {bandeja.datos?.length === 0 && <p className="tenue">No hay justificaciones con estos filtros.</p>}
      <ul className="lista-revision">
        {bandeja.datos?.map((item) => <Revision key={item.id} item={item} alDecidir={bandeja.recargar} />)}
      </ul>
    </section>
  );
}

// Resumen por estudiante con detalle, filtro de fechas y CSV.
export function ResumenCurso({ cursoId }) {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [estudiante, setEstudiante] = useState(null);
  const consulta = new URLSearchParams(Object.entries({ from: desde, to: hasta }).filter(([, valor]) => valor)).toString();
  const datos = useDatos(`/courses/${cursoId}/attendance${consulta ? `?${consulta}` : ''}`);
  const lista = datos.datos?.students || [];
  const detalle = (datos.datos?.records || []).filter((registro) => registro.studentId === estudiante);
  return (
    <section className="tarjeta" aria-labelledby="titulo-resumen-asistencia">
      <h2 id="titulo-resumen-asistencia">Asistencia por estudiante</h2>
      <div className="fila-formulario">
        <Campo etiqueta="Desde" tipo="date" valor={desde} alCambiar={setDesde} />
        <Campo etiqueta="Hasta" tipo="date" valor={hasta} alCambiar={setHasta} />
        <a className="boton secundario" href={`/api/v1/courses/${cursoId}/attendance.csv${consulta ? `?${consulta}` : ''}`} download>Descargar CSV</a>
      </div>
      <MensajeError error={datos.error} />
      {datos.cargando && !datos.datos && <Cargando forma="lista" />}
      {datos.datos && lista.length === 0 && <p className="tenue">Todavía no hay clases con lista pasada en este rango.</p>}
      {lista.length > 0 && (
        <div className="tabla-desplazable">
          <table className="tabla">
            <thead><tr><th scope="col">Estudiante</th><th scope="col">Asistencia</th><th scope="col">Tardías</th><th scope="col">Ausencias</th><th scope="col">Justificadas</th><th scope="col">Rechazadas</th><th scope="col">%</th></tr></thead>
            <tbody>
              {lista.map((fila) => (
                <tr key={fila.studentId}>
                  <th scope="row"><button type="button" className="boton-texto" aria-expanded={estudiante === fila.studentId} onClick={() => setEstudiante(estudiante === fila.studentId ? null : fila.studentId)}>{nombreVisible(fila.studentName)}</button></th>
                  <td>{fila.summary.present}</td><td>{fila.summary.late}</td><td>{fila.summary.absent}</td>
                  <td>{fila.summary.justified}{fila.summary.inReview ? ` (${fila.summary.inReview} en revisión)` : ''}</td><td>{fila.summary.rejected}</td>
                  <td>{fila.summary.attendancePct === null ? '—' : `${String(fila.summary.attendancePct).replace('.', ',')} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {estudiante && (
        <div className="detalle-estudiante">
          <h3>{nombreVisible(lista.find((fila) => fila.studentId === estudiante)?.studentName)}</h3>
          <ResumenAsistencia resumen={lista.find((fila) => fila.studentId === estudiante)?.summary} />
          <DetalleAsistencia registros={detalle} />
        </div>
      )}
    </section>
  );
}

const SECCIONES = [['lista', 'Pasar lista'], ['justificaciones', 'Justificaciones'], ['resumen', 'Resumen']];

// Asistencia del curso para el docente (Parte I).
export default function CursoAsistencia() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const [parametros, setParametros] = useSearchParams();
  const curso = useDatos(`/courses/${id}`);
  const sesiones = useDatos(`/courses/${id}/sessions`);
  const esDocente = usuario.role === 'teacher';
  const seccion = esDocente ? (parametros.get('ver') || 'lista') : 'resumen';
  if (curso.cargando && !curso.datos) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const lista = (sesiones.datos || []).filter((sesion) => sesion.state !== 'cancelled' && new Date(sesion.startsAt) <= new Date(Date.now() + 86400000)).reverse();
  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <p className="tenue">La asistencia es informativa: no cambia la nota. Los comprobantes solo los ven el estudiante y el docente del curso.</p>
      {esDocente && (
        <div className="chips" role="group" aria-label="Secciones de asistencia">
          {SECCIONES.map(([clave, texto]) => (
            <button key={clave} type="button" className={`chip ${seccion === clave ? 'activo' : ''}`} aria-pressed={seccion === clave}
              onClick={() => setParametros({ ver: clave }, { replace: true })}>{texto}</button>
          ))}
        </div>
      )}
      {seccion === 'lista' && (sesiones.datos ? <PaseDeLista cursoId={id} sesiones={lista} /> : <Cargando forma="lista" />)}
      {seccion === 'justificaciones' && <Bandeja cursoId={id} />}
      {seccion === 'resumen' && <ResumenCurso cursoId={id} />}
    </>
  );
}
