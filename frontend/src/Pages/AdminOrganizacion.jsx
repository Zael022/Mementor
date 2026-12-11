import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';

const fechaCorta = (valor) => new Date(`${valor}T00:00:00`).toLocaleDateString('es');

// Periodos académicos: nombre y fechas.
function Periodos({ periodos, alCambiar }) {
  const [datos, setDatos] = useState({ name: '', startsOn: '', endsOn: '' });
  const { enviando, error, ejecutar } = useEnvio();
  async function crear(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.post('/institution/periods', datos))) { setDatos({ name: '', startsOn: '', endsOn: '' }); alCambiar('Periodo creado.'); }
  }
  async function borrar(periodo) {
    if (!(await confirmarAccion(`¿Borrar el periodo «${periodo.name}»? Los grupos que lo usan quedarán sin periodo.`))) return;
    if (await ejecutar(() => api.delete(`/institution/periods/${periodo.id}`))) alCambiar('Periodo borrado.');
  }
  return (
    <section className="tarjeta" aria-labelledby="titulo-periodos">
      <h2 id="titulo-periodos">Periodos académicos</h2>
      <form className="fila-formulario" onSubmit={crear}>
        <Campo etiqueta="Nombre" valor={datos.name} alCambiar={(name) => setDatos({ ...datos, name })} required minLength={2} maxLength={80} placeholder="2027-1" />
        <Campo etiqueta="Inicio" tipo="date" valor={datos.startsOn} alCambiar={(startsOn) => setDatos({ ...datos, startsOn })} required />
        <Campo etiqueta="Fin" tipo="date" valor={datos.endsOn} alCambiar={(endsOn) => setDatos({ ...datos, endsOn })} required min={datos.startsOn || undefined} />
        <button type="submit" className="boton" disabled={enviando}>Crear periodo</button>
      </form>
      <MensajeError error={error} />
      {periodos.length === 0 ? <p className="tenue">Aún no hay periodos.</p> : (
        <ul className="lista-simple">
          {periodos.map((periodo) => (
            <li key={periodo.id}>
              <span><strong>{periodo.name}</strong> <span className="tenue">del {fechaCorta(periodo.startsOn)} al {fechaCorta(periodo.endsOn)}</span></span>
              <button type="button" className="boton secundario" disabled={enviando} onClick={() => borrar(periodo)}>Borrar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Integrantes de un grupo: solo estudiantes de la institución.
function MiembrosGrupo({ grupo, alCambiar }) {
  const miembros = useDatos(`/institution/groups/${grupo.id}/members`);
  const [busqueda, setBusqueda] = useState('');
  const [consulta, setConsulta] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => setConsulta(busqueda.trim()), 300);
    return () => clearTimeout(espera);
  }, [busqueda]);
  const candidatos = useDatos(consulta.length >= 2 ? `/users?role=student&limit=10&q=${encodeURIComponent(consulta)}` : null);
  const { enviando, error, ejecutar } = useEnvio();
  const yaEstan = new Set((miembros.datos || []).map((m) => m.id));

  async function agregar(persona) {
    if (await ejecutar(() => api.post(`/institution/groups/${grupo.id}/members`, { userIds: [persona.id] }))) { miembros.recargar(); alCambiar(`${persona.displayName} se unió a ${grupo.name}.`); }
  }
  async function quitar(persona) {
    if (await ejecutar(() => api.delete(`/institution/groups/${grupo.id}/members/${persona.id}`))) { miembros.recargar(); alCambiar(`${persona.displayName} salió de ${grupo.name}.`); }
  }

  return (
    <div className="miembros-grupo">
      <Campo etiqueta={`Añadir estudiantes a ${grupo.name}`} tipo="search" valor={busqueda} alCambiar={setBusqueda} maxLength={100} ayuda="Escribe al menos dos letras del nombre o del correo." />
      {candidatos.datos?.length > 0 && (
        <ul className="lista-simple" aria-label="Estudiantes encontrados">
          {candidatos.datos.map((persona) => (
            <li key={persona.id}>
              <span>{persona.displayName} <span className="tenue pequeno">{persona.email}</span></span>
              {yaEstan.has(persona.id) ? <span className="tenue pequeno">Ya está</span>
                : <button type="button" className="boton secundario" disabled={enviando} onClick={() => agregar(persona)}>Añadir</button>}
            </li>
          ))}
        </ul>
      )}
      {candidatos.datos?.length === 0 && <p className="tenue pequeno">Ningún estudiante coincide.</p>}
      <MensajeError error={error || miembros.error || candidatos.error} />
      {miembros.cargando && !miembros.datos && <Cargando />}
      {miembros.datos?.length === 0 && <p className="tenue">El grupo no tiene integrantes.</p>}
      {miembros.datos?.length > 0 && (
        <ul className="lista-simple" aria-label={`Integrantes de ${grupo.name}`}>
          {miembros.datos.map((persona) => (
            <li key={persona.id}>
              <span>{persona.displayName} <span className="tenue pequeno">{persona.email}</span></span>
              <button type="button" className="boton secundario" disabled={enviando} onClick={() => quitar(persona)}>Quitar</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Grupos de estudiantes, opcionalmente ligados a un periodo.
function Grupos({ grupos, periodos, alCambiar }) {
  const [datos, setDatos] = useState({ name: '', periodId: '' });
  const [abierto, setAbierto] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  async function crear(evento) {
    evento.preventDefault();
    const cuerpo = { name: datos.name, periodId: datos.periodId ? Number(datos.periodId) : null };
    if (await ejecutar(() => api.post('/institution/groups', cuerpo))) { setDatos({ name: '', periodId: datos.periodId }); alCambiar('Grupo creado.'); }
  }
  async function borrar(grupo) {
    if (!(await confirmarAccion(`¿Borrar el grupo «${grupo.name}»? Sus estudiantes no se borran; solo dejan de estar agrupados.`))) return;
    if (await ejecutar(() => api.delete(`/institution/groups/${grupo.id}`))) alCambiar('Grupo borrado.');
  }
  return (
    <section className="tarjeta" aria-labelledby="titulo-grupos">
      <h2 id="titulo-grupos">Grupos de estudiantes</h2>
      <form className="fila-formulario" onSubmit={crear}>
        <Campo etiqueta="Nombre del grupo" valor={datos.name} alCambiar={(name) => setDatos({ ...datos, name })} required maxLength={80} placeholder="Primero A" />
        <Campo etiqueta="Periodo" tipo="select" valor={datos.periodId} alCambiar={(periodId) => setDatos({ ...datos, periodId })}
          opciones={[{ valor: '', texto: 'Sin periodo' }, ...periodos.map((p) => ({ valor: String(p.id), texto: p.name }))]} />
        <button type="submit" className="boton" disabled={enviando}>Crear grupo</button>
      </form>
      <MensajeError error={error} />
      {grupos.length === 0 ? <p className="tenue">Aún no hay grupos.</p> : (
        <ul className="lista-grupos">
          {grupos.map((grupo) => (
            <li key={grupo.id}>
              <div className="grupo-cabecera">
                <span><strong>{grupo.name}</strong> <span className="tenue">{grupo.period ? `· ${grupo.period.name} ` : ''}· {grupo.members} {grupo.members === 1 ? 'estudiante' : 'estudiantes'}</span></span>
                <span className="acciones">
                  <button type="button" className="boton secundario" aria-expanded={abierto === grupo.id} onClick={() => setAbierto(abierto === grupo.id ? null : grupo.id)}>
                    {abierto === grupo.id ? 'Cerrar' : 'Integrantes'}
                  </button>
                  <button type="button" className="boton secundario" disabled={enviando} onClick={() => borrar(grupo)}>Borrar</button>
                </span>
              </div>
              {abierto === grupo.id && <MiembrosGrupo grupo={grupo} alCambiar={alCambiar} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Políticas vigentes: el plazo de justificación lo decide la institución; los topes de IA, la plataforma.
function Politicas({ politicas, alCambiar }) {
  const flags = Object.entries(politicas.flags || {});
  const [dias, setDias] = useState(String(politicas.justificationDays ?? 5));
  const { enviando, error, ejecutar } = useEnvio();
  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.patch('/institution/attendance-settings', { justificationDays: Number(dias) }))) alCambiar('Plazo de justificación guardado.');
  }
  return (
    <section className="tarjeta" aria-labelledby="titulo-politicas">
      <h2 id="titulo-politicas">Políticas vigentes</h2>
      <form className="fila-formulario" onSubmit={guardar}>
        <Campo etiqueta="Días para justificar una inasistencia" tipo="number" valor={dias} alCambiar={setDias} min={1} max={30} required
          ayuda="Vale para todos los cursos de la institución (de 1 a 30 días)." />
        <button type="submit" className="boton secundario" disabled={enviando || Number(dias) === politicas.justificationDays}>Guardar plazo</button>
      </form>
      <MensajeError error={error} />
      <dl className="lista-datos">
        <dt>Consultas diarias al tutor de IA, toda la institución</dt><dd>{politicas.aiDailyQuestionLimit ?? '—'}</dd>
        <dt>Consultas diarias al tutor de IA por persona</dt><dd>{politicas.aiDailyQuestionLimitPerUser ?? '—'}</dd>
        <dt>Documentos máximos por curso para el tutor</dt><dd>{politicas.maxDocuments ?? '—'}</dd>
      </dl>
      <h3>Funciones activadas por la plataforma</h3>
      {flags.length === 0 ? <p className="tenue">No hay funciones opcionales configuradas.</p> : (
        <ul className="lista-simple">
          {flags.map(([clave, activa]) => <li key={clave}><code>{clave}</code> <span className={`insignia ${activa ? 'active' : 'disabled'}`}>{activa ? 'Activa' : 'Apagada'}</span></li>)}
        </ul>
      )}
      <p className="tenue pequeno">Los topes de IA y las funciones opcionales los fija la plataforma; si necesitas cambiarlos, abre una solicitud de soporte.</p>
    </section>
  );
}

// Fase 4a: organización académica de la institución.
export default function AdminOrganizacion() {
  const periodos = useDatos('/institution/periods');
  const grupos = useDatos('/institution/groups');
  const politicas = useDatos('/institution/policies');
  const [hecho, setHecho] = useState('');
  const alCambiar = (mensaje) => { setHecho(mensaje); periodos.recargar(); grupos.recargar(); politicas.recargar(); };

  return (
    <>
      <h1>Organización académica</h1>
      <p className="tenue">Periodos, grupos de estudiantes y políticas. Para dar de alta a muchas personas a la vez, usa la <Link to="/admin/usuarios/importar">importación por CSV</Link>.</p>
      <Aviso tipo="exito">{hecho}</Aviso>
      <MensajeError error={periodos.error || grupos.error || politicas.error} />
      {(periodos.cargando && !periodos.datos) || (grupos.cargando && !grupos.datos) ? <Cargando forma="lista" /> : null}
      {periodos.datos && <Periodos periodos={periodos.datos} alCambiar={alCambiar} />}
      {periodos.datos && grupos.datos && <Grupos grupos={grupos.datos} periodos={periodos.datos} alCambiar={alCambiar} />}
      {politicas.datos && <Politicas key={politicas.datos.justificationDays} politicas={politicas.datos} alCambiar={alCambiar} />}
    </>
  );
}
