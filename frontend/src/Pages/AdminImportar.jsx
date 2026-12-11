import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import { Aviso, MensajeError } from '../Componentes/Estados.jsx';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';
import { fechaHoraCompleta } from '../utils/fechas.js';

const NOMBRE_ROL = { student: 'Estudiante', teacher: 'Docente', auditor: 'Auditoría' };
const PLANTILLA = 'correo,nombre,rol,grupo\nana.perez@ejemplo.edu,Ana Pérez,estudiante,Primero A\nluis.mora@ejemplo.edu,Luis Mora,docente,\n';
const MAX_BYTES = 200000;

// Enlaces de activación de las cuentas creadas: se muestran una sola vez.
function EnlacesCreados({ creadas }) {
  const [copiado, setCopiado] = useState(false);
  const enlaces = creadas.map((c) => `${c.displayName},${c.email},${window.location.origin}/activar?token=${c.invitationToken}`).join('\n');
  async function copiar() {
    try { await navigator.clipboard.writeText(`nombre,correo,enlace\n${enlaces}`); setCopiado(true); } catch { setCopiado(false); }
  }
  return (
    <section className="tarjeta destacada" role="status" aria-labelledby="titulo-creadas">
      <h2 id="titulo-creadas">{creadas.length} {creadas.length === 1 ? 'cuenta creada' : 'cuentas creadas'}</h2>
      <p>No se envió ningún correo. Comparte cada enlace de forma privada: solo se muestran ahora y vencen el {fechaHoraCompleta(creadas[0].invitationExpiresAt)}. Si alguno vence, genera otro desde Usuarios.</p>
      <textarea readOnly rows={Math.min(10, creadas.length + 1)} value={`nombre,correo,enlace\n${enlaces}`} aria-label="Enlaces de activación" onFocus={(evento) => evento.target.select()} />
      <div className="acciones">
        <button type="button" className="boton" onClick={copiar}>{copiado ? 'Copiados' : 'Copiar todos'}</button>
        <Link className="boton secundario" to="/admin/usuarios">Ir a Usuarios</Link>
      </div>
    </section>
  );
}

// Fase 4a: alta de personas por CSV. Primero se revisa sin guardar; luego se confirma en una sola operación.
export default function AdminImportar() {
  const [csv, setCsv] = useState('');
  const [revision, setRevision] = useState(null);
  const [creadas, setCreadas] = useState(null);
  const [aviso, setAviso] = useState('');
  const { enviando, error, ejecutar, limpiarError } = useEnvio();

  function cambiarTexto(valor) {
    setCsv(valor);
    setRevision(null);
    limpiarError();
  }

  async function leerArchivo(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    if (archivo.size > MAX_BYTES) { setAviso('El archivo pesa más de 200 KB. Divide la lista en varios archivos.'); return; }
    setAviso('');
    cambiarTexto(await archivo.text());
  }

  async function revisar(evento) {
    evento.preventDefault();
    setCreadas(null);
    const respuesta = await ejecutar(() => api.post('/institution/users/import', { csv }));
    if (respuesta) setRevision(respuesta.data);
  }

  async function importar() {
    if (!(await confirmarAccion(`Se crearán ${revision.valid} cuentas con activación pendiente. ¿Continuar?`))) return;
    const respuesta = await ejecutar(() => api.post('/institution/users/import', { csv, confirm: true }));
    if (!respuesta) return;
    setCreadas(respuesta.data.created);
    setRevision(null);
    setCsv('');
  }

  return (
    <>
      <p><Link to="/admin/usuarios">Volver a Usuarios</Link></p>
      <h1>Importar personas</h1>
      <p className="tenue">
        Sube un CSV con las columnas <code>correo, nombre, rol, grupo</code> (hasta 200 personas). El rol puede ser estudiante, docente o auditoría; el grupo es opcional,
        solo para estudiantes, y debe existir en <Link to="/admin/organizacion">Organización</Link>. Nada se guarda hasta que confirmes.
      </p>
      {creadas?.length > 0 && <EnlacesCreados creadas={creadas} />}
      <form className="tarjeta" onSubmit={revisar}>
        <div className="acciones">
          <label className="boton secundario carga-csv">
            Elegir archivo CSV
            <input type="file" accept=".csv,text/csv" onChange={leerArchivo} className="solo-lector" />
          </label>
          <a className="boton secundario" href={`data:text/csv;charset=utf-8,${encodeURIComponent(PLANTILLA)}`} download="plantilla-personas.csv">Descargar plantilla</a>
        </div>
        <Campo etiqueta="Contenido del CSV" tipo="textarea" filas={8} valor={csv} alCambiar={cambiarTexto} maxLength={MAX_BYTES} required
          ayuda="También puedes pegarlo aquí. Se aceptan comas o punto y coma." spellCheck={false} />
        <Aviso tipo="error">{aviso}</Aviso>
        <MensajeError error={error} />
        <button type="submit" className="boton" disabled={enviando || !csv.trim()} aria-busy={enviando}>{enviando && !revision ? 'Revisando…' : 'Revisar'}</button>
      </form>

      {revision && (
        <section className="tarjeta" aria-labelledby="titulo-revision">
          <h2 id="titulo-revision">Revisión</h2>
          <p role="status">{revision.total} filas: <strong>{revision.valid} listas</strong>{revision.invalid > 0 && <>, <strong className="texto-error">{revision.invalid} con errores</strong></>}.</p>
          <div className="tabla-contenedor">
            <table>
              <thead><tr><th scope="col">Línea</th><th scope="col">Correo</th><th scope="col">Nombre</th><th scope="col">Rol</th><th scope="col">Grupo</th><th scope="col">Revisión</th></tr></thead>
              <tbody>
                {revision.rows.map((fila) => (
                  <tr key={fila.line} className={fila.errors.length ? 'fila-error' : undefined}>
                    <td>{fila.line}</td><td>{fila.email}</td><td>{fila.name}</td><td>{NOMBRE_ROL[fila.role] || '—'}</td><td>{fila.group || '—'}</td>
                    <td>{fila.errors.length ? <span className="texto-error">{fila.errors.join(' ')}</span> : 'Lista'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {revision.invalid > 0
            ? <p className="tenue">Corrige las filas con errores en el CSV y vuelve a revisar.</p>
            : <button type="button" className="boton" disabled={enviando || revision.valid === 0} aria-busy={enviando} onClick={importar}>{enviando ? 'Importando…' : `Importar ${revision.valid} ${revision.valid === 1 ? 'persona' : 'personas'}`}</button>}
        </section>
      )}
    </>
  );
}
