import { useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

const GRAVEDADES = [{ valor: 'low', texto: 'Baja' }, { valor: 'medium', texto: 'Media' }, { valor: 'high', texto: 'Alta' }];
const ESTADOS = [{ valor: 'open', texto: 'Abierto' }, { valor: 'acknowledged', texto: 'En atención' }, { valor: 'resolved', texto: 'Resuelto' }];
const ALCANCES = [
  { valor: 'institution', texto: 'Toda la institución' },
  { valor: 'course', texto: 'Un curso' },
  { valor: 'user', texto: 'Una cuenta' },
  { valor: 'agent', texto: 'Un asistente de IA' },
  { valor: 'other', texto: 'Otro' },
];
const AYUDA_REFERENCIA = { course: 'Código o número del curso.', user: 'Número de la cuenta.', agent: 'Nombre del asistente.', other: 'Describe brevemente qué se revisó.' };
const texto = (lista, valor) => lista.find((opcion) => opcion.valor === valor)?.texto || valor;
const CLASE_GRAVEDAD = { low: 'pending', medium: 'draft', high: 'disabled' };
const CLASE_ESTADO = { open: 'draft', acknowledged: 'processing', resolved: 'active' };
const VACIO = { title: '', description: '', severity: 'medium', scopeType: 'institution', scopeRef: '', evidencia: '' };

// Convierte las líneas de evidencia en registros: «#123 nota» enlaza la entrada 123 de la bitácora.
function leerEvidencia(texto) {
  return texto.split('\n').map((linea) => linea.trim()).filter(Boolean).slice(0, 20).map((linea) => {
    const enlace = linea.match(/^#(\d+)\s*(.*)$/);
    return enlace ? { auditLogId: Number(enlace[1]), ...(enlace[2] ? { note: enlace[2].slice(0, 300) } : {}) } : { note: linea.slice(0, 300) };
  });
}

// Formulario de la auditoría para registrar un hallazgo.
function NuevoHallazgo({ alCrear }) {
  const [datos, setDatos] = useState(VACIO);
  const { enviando, error, ejecutar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));

  async function enviar(evento) {
    evento.preventDefault();
    const { evidencia, scopeRef, ...resto } = datos;
    const cuerpo = { ...resto, scopeRef: datos.scopeType === 'institution' ? null : scopeRef.trim() || null, evidence: leerEvidencia(evidencia) };
    if (await ejecutar(() => api.post('/audit/findings', cuerpo))) { setDatos(VACIO); alCrear(); }
  }

  return (
    <form className="tarjeta" onSubmit={enviar} aria-labelledby="titulo-nuevo-hallazgo">
      <h2 id="titulo-nuevo-hallazgo">Nuevo hallazgo</h2>
      <Campo etiqueta="Título" valor={datos.title} alCambiar={cambiar('title')} required minLength={4} maxLength={160} />
      <Campo etiqueta="Qué se encontró" tipo="textarea" valor={datos.description} alCambiar={cambiar('description')} required minLength={10} maxLength={5000} />
      <div className="fila-formulario">
        <Campo etiqueta="Gravedad" tipo="select" valor={datos.severity} alCambiar={cambiar('severity')} opciones={GRAVEDADES} />
        <Campo etiqueta="Alcance" tipo="select" valor={datos.scopeType} alCambiar={cambiar('scopeType')} opciones={ALCANCES} />
        {datos.scopeType !== 'institution' && (
          <Campo etiqueta="Referencia" valor={datos.scopeRef} alCambiar={cambiar('scopeRef')} maxLength={120} ayuda={AYUDA_REFERENCIA[datos.scopeType]} />
        )}
      </div>
      <Campo etiqueta="Evidencia (opcional)" tipo="textarea" filas={3} valor={datos.evidencia} alCambiar={cambiar('evidencia')}
        ayuda="Una por línea. Empieza con #número para enlazar una entrada de la bitácora; por ejemplo: #120 acceso fuera de horario." />
      <MensajeError error={error} />
      <button type="submit" className="boton" disabled={enviando} aria-busy={enviando}>{enviando ? 'Guardando…' : 'Registrar hallazgo'}</button>
    </form>
  );
}

// Respuesta de la dirección: estado y texto.
function Respuesta({ hallazgo, alGuardar }) {
  const [estado, setEstado] = useState(hallazgo.status);
  const [respuesta, setRespuesta] = useState(hallazgo.response || '');
  const { enviando, error, ejecutar } = useEnvio();
  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.patch(`/audit/findings/${hallazgo.id}`, { status: estado, response: respuesta.trim() }))) alGuardar();
  }
  return (
    <form onSubmit={guardar} className="respuesta-hallazgo">
      <Campo etiqueta="Respuesta de la dirección" tipo="textarea" filas={3} valor={respuesta} alCambiar={setRespuesta} maxLength={5000} />
      <div className="fila-formulario">
        <Campo etiqueta="Estado" tipo="select" valor={estado} alCambiar={setEstado} opciones={ESTADOS} />
        <button type="submit" className="boton secundario" disabled={enviando} aria-busy={enviando}>Guardar respuesta</button>
      </div>
      <MensajeError error={error} />
    </form>
  );
}

// Fase 4a: centro de hallazgos. La auditoría los escribe; la dirección responde y cambia el estado.
export default function Hallazgos() {
  const { usuario } = useSesion();
  const esAuditoria = usuario.role === 'auditor';
  const [estado, setEstado] = useState('');
  const [hecho, setHecho] = useState('');
  const lista = useDatos(`/audit/findings${estado ? `?status=${estado}` : ''}`);
  const recargar = (mensaje) => { setHecho(mensaje); lista.recargar(); };

  return (
    <>
      <h1>Hallazgos de auditoría</h1>
      <p className="tenue">{esAuditoria
        ? 'Registra lo que encuentres al revisar la bitácora. Puedes corregir tus hallazgos mientras sigan abiertos; la dirección responde.'
        : 'La auditoría registra aquí lo que encuentra. Responde cada hallazgo y marca su avance.'}</p>
      {esAuditoria && <NuevoHallazgo alCrear={() => recargar('Hallazgo registrado.')} />}
      <Aviso tipo="exito">{hecho}</Aviso>
      <div className="fila-formulario">
        <Campo etiqueta="Estado" tipo="select" valor={estado} alCambiar={setEstado} opciones={[{ valor: '', texto: 'Todos' }, ...ESTADOS]} />
        <a className="boton secundario" href="/api/v1/reports/findings.csv" download>Descargar CSV</a>
      </div>
      <MensajeError error={lista.error} />
      {lista.cargando && !lista.datos && <Cargando forma="lista" />}
      {lista.datos?.length === 0 && <EstadoVacio titulo="No hay hallazgos" detalle={esAuditoria ? 'Cuando registres uno aparecerá aquí.' : 'La auditoría no ha registrado hallazgos.'} />}
      <ul className="lista-hallazgos">
        {lista.datos?.map((hallazgo) => (
          <li key={hallazgo.id} className={`tarjeta hallazgo gravedad-${hallazgo.severity}`}>
            <div className="hallazgo-cabecera">
              <h2>{hallazgo.title}</h2>
              <span>
                <span className={`insignia ${CLASE_GRAVEDAD[hallazgo.severity]}`}>Gravedad {texto(GRAVEDADES, hallazgo.severity).toLowerCase()}</span>{' '}
                <span className={`insignia ${CLASE_ESTADO[hallazgo.status]}`}>{texto(ESTADOS, hallazgo.status)}</span>
              </span>
            </div>
            <p className="tenue pequeno">
              {texto(ALCANCES, hallazgo.scopeType)}{hallazgo.scopeRef && `: ${hallazgo.scopeRef}`} · {hallazgo.auditor?.displayName || 'Auditoría'} · {new Date(hallazgo.createdAt).toLocaleDateString('es')}
            </p>
            <p className="texto-mensaje">{hallazgo.description}</p>
            {hallazgo.evidence.length > 0 && (
              <ul className="evidencias" aria-label="Evidencia">
                {hallazgo.evidence.map((item, i) => <li key={i}>{item.auditLogId && <strong>Bitácora #{item.auditLogId}</strong>} {item.note}</li>)}
              </ul>
            )}
            {esAuditoria && hallazgo.response && <p className="respuesta-dada"><strong>Respuesta:</strong> {hallazgo.response}</p>}
            {!esAuditoria && <Respuesta hallazgo={hallazgo} alGuardar={() => recargar('Respuesta guardada.')} />}
          </li>
        ))}
      </ul>
    </>
  );
}
