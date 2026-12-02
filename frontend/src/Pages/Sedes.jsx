import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import Desplegable from '../Componentes/Desplegable.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import Mapa from '../Componentes/Mapa.jsx';
import { Accesibilidad, ComoLlegar } from '../Componentes/UbicacionClase.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { CENTRO_INICIAL } from '../utils/mapas.js';

// Sedes físicas de la institución (Parte E). Todas las personas las consultan; la administración las gestiona.
// La dirección y las indicaciones siempre están como texto: el mapa es un apoyo que se carga aparte.

const numeroO = (texto) => (texto === '' || texto == null ? null : Number(texto));

// Coordenadas: se escriben o se eligen con un clic en el mapa.
function Coordenadas({ latitud, longitud, alCambiar, requeridas }) {
  const [verMapa, setVerMapa] = useState(false);
  const punto = latitud !== '' && longitud !== '' ? { latitude: Number(latitud), longitude: Number(longitud) } : null;
  return (
    <fieldset className="coordenadas">
      <legend>Ubicación en el mapa{requeridas ? '' : ' (opcional)'}</legend>
      <div className="fila-formulario">
        <Campo etiqueta="Latitud" tipo="number" step="any" min={-90} max={90} valor={latitud} alCambiar={(valor) => alCambiar(valor, longitud)} required={requeridas} />
        <Campo etiqueta="Longitud" tipo="number" step="any" min={-180} max={180} valor={longitud} alCambiar={(valor) => alCambiar(latitud, valor)} required={requeridas} />
        <button type="button" className="boton secundario" aria-expanded={verMapa} onClick={() => setVerMapa(!verMapa)}>{verMapa ? 'Ocultar mapa' : 'Elegir en el mapa'}</button>
      </div>
      {verMapa && (
        <>
          <p className="tenue pequeno">Haz clic en el mapa para marcar el punto. También puedes escribir las coordenadas.</p>
          <Mapa puntos={punto ? [{ ...punto, etiqueta: 'Punto elegido' }] : [{ ...CENTRO_INICIAL }]} zoom={punto ? 17 : 8}
            etiqueta="Mapa para elegir la ubicación" alElegir={({ latitude, longitude }) => alCambiar(String(latitude), String(longitude))} />
        </>
      )}
    </fieldset>
  );
}

function FormularioSede({ inicial, alGuardar, alCancelar }) {
  const [datos, setDatos] = useState({
    name: inicial?.name ?? '', address: inicial?.address ?? '', latitude: inicial ? String(inicial.latitude) : '', longitude: inicial ? String(inicial.longitude) : '',
    openingHours: inicial?.openingHours ?? '', phone: inicial?.phone ?? '', accessNotes: inicial?.accessNotes ?? '', directions: inicial?.directions ?? '',
  });
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));
  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = { ...datos, latitude: Number(datos.latitude), longitude: Number(datos.longitude) };
    if (await ejecutar(() => (inicial ? api.patch(`/campuses/${inicial.id}`, cuerpo) : api.post('/campuses', cuerpo)))) alGuardar();
  }
  return (
    <form className="tarjeta formulario" onSubmit={guardar}>
      <Campo etiqueta="Nombre de la sede" valor={datos.name} alCambiar={cambiar('name')} required minLength={2} maxLength={120} />
      <Campo etiqueta="Dirección escrita" valor={datos.address} alCambiar={cambiar('address')} required minLength={5} maxLength={300} ayuda="Como la escribirías para alguien que llega por primera vez." />
      <Coordenadas latitud={datos.latitude} longitud={datos.longitude} requeridas alCambiar={(latitud, longitud) => setDatos((previo) => ({ ...previo, latitude: latitud, longitude: longitud }))} />
      <div className="fila-formulario">
        <Campo etiqueta="Horario de atención (opcional)" valor={datos.openingHours} alCambiar={cambiar('openingHours')} maxLength={300} />
        <Campo etiqueta="Teléfono institucional (opcional)" tipo="tel" valor={datos.phone} alCambiar={cambiar('phone')} maxLength={40} />
      </div>
      <Campo etiqueta="Notas de acceso (opcional)" tipo="textarea" filas={2} valor={datos.accessNotes} alCambiar={cambiar('accessNotes')} maxLength={2000} ayuda="Entradas, parqueo y transporte público cercano." />
      <Campo etiqueta="Indicaciones para llegar (opcional)" tipo="textarea" filas={3} valor={datos.directions} alCambiar={cambiar('directions')} maxLength={4000} ayuda="Por ejemplo: «Entra por el portón norte; el edificio B está a la derecha»." />
      <div className="acciones">
        <button type="submit" className="boton" disabled={enviando}>{inicial ? 'Guardar sede' : 'Crear sede'}</button>
        {alCancelar && <button type="button" className="boton secundario" onClick={alCancelar}>Cancelar</button>}
      </div>
      <MensajeError error={error} />
    </form>
  );
}

function FormularioEdificio({ sedeId, inicial, alGuardar, alCancelar }) {
  const [datos, setDatos] = useState({
    name: inicial?.name ?? '', latitude: inicial?.latitude != null ? String(inicial.latitude) : '', longitude: inicial?.longitude != null ? String(inicial.longitude) : '',
    directions: inicial?.directions ?? '', hasRamp: inicial?.accessibility.ramp ?? false, hasElevator: inicial?.accessibility.elevator ?? false, hasAccessibleRestroom: inicial?.accessibility.accessibleRestroom ?? false,
  });
  const { enviando, error, ejecutar } = useEnvio();
  const casilla = (campo, texto) => (
    <label className="casilla"><input type="checkbox" checked={datos[campo]} onChange={(evento) => setDatos({ ...datos, [campo]: evento.target.checked })} /> {texto}</label>
  );
  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = { ...datos, latitude: numeroO(datos.latitude), longitude: numeroO(datos.longitude) };
    if (await ejecutar(() => (inicial ? api.patch(`/campus-buildings/${inicial.id}`, cuerpo) : api.post(`/campuses/${sedeId}/buildings`, cuerpo)))) {
      if (!inicial) setDatos({ ...datos, name: '', latitude: '', longitude: '', directions: '' });
      alGuardar();
    }
  }
  return (
    <form className="formulario" onSubmit={guardar}>
      <Campo etiqueta="Nombre o número del edificio" valor={datos.name} alCambiar={(valor) => setDatos({ ...datos, name: valor })} required maxLength={120} />
      <Coordenadas latitud={datos.latitude} longitud={datos.longitude} alCambiar={(latitud, longitud) => setDatos({ ...datos, latitude: latitud, longitude: longitud })} />
      <Campo etiqueta="Indicaciones dentro de la sede (opcional)" tipo="textarea" filas={2} valor={datos.directions} alCambiar={(valor) => setDatos({ ...datos, directions: valor })} maxLength={4000} />
      <fieldset><legend>Accesibilidad</legend>{casilla('hasRamp', 'Rampa')}{casilla('hasElevator', 'Ascensor')}{casilla('hasAccessibleRestroom', 'Baño accesible')}</fieldset>
      <div className="acciones">
        <button type="submit" className="boton secundario" disabled={enviando}>{inicial ? 'Guardar edificio' : 'Agregar edificio'}</button>
        {alCancelar && <button type="button" className="boton-texto" onClick={alCancelar}>Cancelar</button>}
      </div>
      <MensajeError error={error} />
    </form>
  );
}

function FormularioAula({ sede, alGuardar }) {
  const [datos, setDatos] = useState({ name: '', buildingId: '', floor: '', capacity: '', directions: '' });
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));
  async function guardar(evento) {
    evento.preventDefault();
    const cuerpo = { name: datos.name, buildingId: datos.buildingId ? Number(datos.buildingId) : null, floor: datos.floor || null, capacity: datos.capacity ? Number(datos.capacity) : null, directions: datos.directions || null };
    if (await ejecutar(() => api.post(`/campuses/${sede.id}/classrooms`, cuerpo))) {
      setDatos({ name: '', buildingId: datos.buildingId, floor: '', capacity: '', directions: '' });
      alGuardar();
    }
  }
  return (
    <form className="formulario" onSubmit={guardar}>
      <div className="fila-formulario">
        <Campo etiqueta="Nombre o número del aula" valor={datos.name} alCambiar={cambiar('name')} required maxLength={120} />
        <Campo etiqueta="Edificio" tipo="select" valor={datos.buildingId} alCambiar={cambiar('buildingId')} opciones={[{ valor: '', texto: 'Sin edificio' }, ...sede.buildings.map((item) => ({ valor: String(item.id), texto: item.name }))]} />
        <Campo etiqueta="Piso (opcional)" valor={datos.floor} alCambiar={cambiar('floor')} maxLength={30} />
        <Campo etiqueta="Capacidad (opcional)" tipo="number" min={1} max={5000} valor={datos.capacity} alCambiar={cambiar('capacity')} />
      </div>
      <Campo etiqueta="Indicaciones para encontrar el aula (opcional)" valor={datos.directions} alCambiar={cambiar('directions')} maxLength={4000} />
      <button type="submit" className="boton secundario" disabled={enviando}>Agregar aula</button>
      <MensajeError error={error} />
    </form>
  );
}

// Foto opcional de la entrada (sede o edificio).
function Foto({ url, alt, rutaSubir, gestiona, alCambiar }) {
  const { enviando, error, ejecutar } = useEnvio();
  async function subir(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;
    const datos = new FormData();
    datos.append('photo', archivo);
    if (await ejecutar(() => api.upload(rutaSubir, datos))) alCambiar();
    evento.target.value = '';
  }
  return (
    <div className="foto-lugar">
      {url && <img src={url} alt={alt} loading="lazy" />}
      {gestiona && (
        <div className="acciones">
          <label className="boton secundario">
            {url ? 'Cambiar foto' : 'Subir foto de la entrada'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="solo-lector" disabled={enviando} onChange={subir} />
          </label>
          {url && <button type="button" className="boton-texto" disabled={enviando} onClick={() => ejecutar(() => api.delete(rutaSubir)).then(alCambiar)}>Quitar foto</button>}
        </div>
      )}
      <MensajeError error={error} />
    </div>
  );
}

function Sede({ sede, gestiona, alCambiar }) {
  const [verMapa, setVerMapa] = useState(false);
  const [editando, setEditando] = useState(false);
  const [edificioEditado, setEdificioEditado] = useState(null);
  const { enviando, error, ejecutar } = useEnvio();
  const puntos = [
    { latitude: sede.latitude, longitude: sede.longitude, etiqueta: sede.name },
    ...sede.buildings.filter((item) => item.latitude != null).map((item) => ({ latitude: item.latitude, longitude: item.longitude, etiqueta: item.name })),
  ];
  const borrar = (ruta) => ejecutar(() => api.delete(ruta)).then((respuesta) => respuesta && alCambiar());

  if (editando) return <FormularioSede inicial={sede} alGuardar={() => { setEditando(false); alCambiar(); }} alCancelar={() => setEditando(false)} />;
  return (
    <article className="tarjeta sede" aria-labelledby={`sede-${sede.id}`}>
      <h2 id={`sede-${sede.id}`}>{sede.name}</h2>
      <p>{sede.address}</p>
      <ul className="meta">
        {sede.openingHours && <li>Horario: {sede.openingHours}</li>}
        {sede.phone && <li>Teléfono: <a href={`tel:${sede.phone.replace(/[^0-9+]/g, '')}`}>{sede.phone}</a></li>}
      </ul>
      {sede.accessNotes && <p className="pequeno">Acceso: {sede.accessNotes}</p>}
      {sede.directions && <p className="pequeno">Indicaciones: {sede.directions}</p>}
      <Foto url={sede.photoUrl} alt={`Entrada de ${sede.name}`} rutaSubir={`/campuses/${sede.id}/photo`} gestiona={gestiona} alCambiar={alCambiar} />
      <div className="acciones">
        <button type="button" className="boton secundario" aria-expanded={verMapa} onClick={() => setVerMapa(!verMapa)}>{verMapa ? 'Ocultar mapa' : 'Ver mapa'}</button>
        {gestiona && <button type="button" className="boton secundario" onClick={() => setEditando(true)}>Editar sede</button>}
        {gestiona && <button type="button" className="boton peligro" disabled={enviando} onClick={() => borrar(`/campuses/${sede.id}`)}>Eliminar sede</button>}
      </div>
      {verMapa && <Mapa puntos={puntos} etiqueta={`Mapa de ${sede.name}`} />}
      <ComoLlegar punto={{ latitude: sede.latitude, longitude: sede.longitude }} nombre={sede.name} />
      <MensajeError error={error} />

      <h3>Edificios</h3>
      {sede.buildings.length === 0 && <p className="tenue">Sin edificios registrados.</p>}
      <ul className="lista-simple">
        {sede.buildings.map((edificio) => (
          <li key={edificio.id}>
            {edificioEditado === edificio.id
              ? <FormularioEdificio sedeId={sede.id} inicial={edificio} alGuardar={() => { setEdificioEditado(null); alCambiar(); }} alCancelar={() => setEdificioEditado(null)} />
              : (
                <>
                  <strong>{edificio.name}</strong>
                  {edificio.directions && <p className="pequeno">{edificio.directions}</p>}
                  <Accesibilidad edificio={edificio} />
                  <Foto url={edificio.photoUrl} alt={`Entrada de ${edificio.name}`} rutaSubir={`/campus-buildings/${edificio.id}/photo`} gestiona={gestiona} alCambiar={alCambiar} />
                  {gestiona && (
                    <div className="acciones">
                      <button type="button" className="boton-texto" onClick={() => setEdificioEditado(edificio.id)}>Editar</button>
                      <button type="button" className="boton-texto" disabled={enviando} onClick={() => borrar(`/campus-buildings/${edificio.id}`)}>Eliminar</button>
                    </div>
                  )}
                </>
              )}
          </li>
        ))}
      </ul>
      {gestiona && <Desplegable etiqueta="Agregar edificio"><FormularioEdificio sedeId={sede.id} alGuardar={alCambiar} /></Desplegable>}

      <h3>Aulas</h3>
      {sede.classrooms.length === 0 && <p className="tenue">Sin aulas registradas.</p>}
      <ul className="lista-simple">
        {sede.classrooms.map((aula) => {
          const edificio = sede.buildings.find((item) => item.id === aula.buildingId);
          return (
            <li key={aula.id}>
              <strong>{aula.name}</strong>
              <span className="tenue pequeno">{[edificio?.name, aula.floor && `piso ${aula.floor}`, aula.capacity && `${aula.capacity} personas`].filter(Boolean).map((texto) => ` · ${texto}`).join('')}</span>
              {aula.directions && <p className="pequeno">{aula.directions}</p>}
              {gestiona && <button type="button" className="boton-texto" disabled={enviando} onClick={() => borrar(`/classrooms/${aula.id}`)}>Eliminar</button>}
            </li>
          );
        })}
      </ul>
      {gestiona && <Desplegable etiqueta="Agregar aula"><FormularioAula sede={sede} alGuardar={alCambiar} /></Desplegable>}
    </article>
  );
}

export default function Sedes() {
  const { usuario } = useSesion();
  const gestiona = usuario.role === 'institution_admin';
  const sedes = useDatos('/campuses');
  const [creada, setCreada] = useState(false);

  return (
    <>
      <header className="encabezado-pagina">
        <h1>Sedes</h1>
        <p className="tenue">Dónde se dan las clases presenciales y cómo llegar. «Cómo llegar» abre tu app de mapas solo con el destino: MENTOR no usa tu ubicación.</p>
      </header>
      {gestiona && (
        <Desplegable etiqueta="Nueva sede" sugerirAbierto={sedes.datos?.length === 0}>
          <FormularioSede alGuardar={() => { setCreada(true); sedes.recargar(); }} />
        </Desplegable>
      )}
      {creada && <Aviso tipo="exito">Sede guardada.</Aviso>}
      <MensajeError error={sedes.error} />
      {sedes.cargando && !sedes.datos && <Cargando forma="tarjetas" />}
      {sedes.datos?.length === 0 && (
        <EstadoVacio titulo="Sin sedes físicas" detalle={gestiona ? 'Si tu institución da clases presenciales, registra la primera sede con sus aulas.' : 'Tu institución trabaja en modo virtual: todas las clases tienen enlace.'} />
      )}
      {sedes.datos?.map((sede) => <Sede key={sede.id} sede={sede} gestiona={gestiona} alCambiar={sedes.recargar} />)}
    </>
  );
}
