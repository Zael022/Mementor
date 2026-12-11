import { useRef, useState } from 'react';
import { anunciar } from '../Componentes/Anunciador.jsx';
import BarraProgreso from '../Componentes/BarraProgreso.jsx';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { confirmarAccion } from '../services/confirmacion.js';
import { fechaHora } from '../utils/fechas.js';

const miles = (numero) => numero.toLocaleString('es-CR');

// Agregar un documento: texto pegado o archivo (se guarda solo el texto extraído).
function AgregarDocumento({ alAgregar }) {
  const [modo, setModo] = useState('texto');
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const archivo = useRef(null);
  const [nombreArchivo, setNombreArchivo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function enviar(evento) {
    evento.preventDefault();
    let peticion;
    if (modo === 'texto') peticion = () => api.post('/me/knowledge/documents', { title: titulo.trim(), text: texto });
    else {
      const datos = new FormData();
      datos.append('file', archivo.current.files[0]);
      if (titulo.trim()) datos.append('title', titulo.trim());
      peticion = () => api.post('/me/knowledge/files', datos);
    }
    if (await ejecutar(peticion)) {
      setTitulo(''); setTexto(''); setNombreArchivo('');
      if (archivo.current) archivo.current.value = '';
      anunciar('Documento agregado a tu base personal.'); alAgregar();
    }
  }

  return (
    <form onSubmit={enviar}>
      <fieldset className="selector-modo">
        <legend>¿Cómo lo agregas?</legend>
        <label><input type="radio" name="modo-documento" checked={modo === 'texto'} onChange={() => setModo('texto')} /> Pegar texto</label>
        <label><input type="radio" name="modo-documento" checked={modo === 'archivo'} onChange={() => setModo('archivo')} /> Subir archivo</label>
      </fieldset>
      <Campo etiqueta={modo === 'texto' ? 'Título' : 'Título (opcional)'} valor={titulo} alCambiar={setTitulo} required={modo === 'texto'} maxLength={160} />
      {modo === 'texto' ? (
        <Campo etiqueta="Texto" tipo="textarea" filas={8} valor={texto} alCambiar={setTexto} required maxLength={60000}
          ayuda={`${miles(texto.length)} de ${miles(60000)} caracteres. No pegues datos personales de otras personas.`} />
      ) : (
        <div className="campo">
          <label htmlFor="archivo-personal">Archivo (PDF con texto, DOCX, TXT o MD; hasta 5 MB)</label>
          <input id="archivo-personal" ref={archivo} type="file" accept=".pdf,.docx,.txt,.md" required onChange={(evento) => setNombreArchivo(evento.target.files[0]?.name ?? '')} />
          <small>Guardamos solo el texto; el archivo se descarta al terminar de leerlo.</small>
        </div>
      )}
      <MensajeError error={error} />
      <button type="submit" className="boton secundario" disabled={enviando || (modo === 'texto' ? !titulo.trim() || texto.trim().length < 40 : !nombreArchivo)} aria-busy={enviando}>
        {enviando ? 'Agregando…' : 'Agregar a mi base'}
      </button>
    </form>
  );
}

// Respuesta con sus fuentes: cada [S1] remite a un fragmento de tus documentos.
function Respuesta({ respuesta }) {
  if (respuesta.status !== 'completed') return <Aviso>{respuesta.message}</Aviso>;
  return (
    <div className="respuesta-personal" role="status">
      {!respuesta.enough && <Aviso>Tus documentos no alcanzan para responder del todo. Esto es lo que dicen:</Aviso>}
      <p>{respuesta.answer}</p>
      {respuesta.sources.length > 0 && (
        <>
          <h3>Fuentes</h3>
          <ol className="fuentes-personales">
            {respuesta.sources.map((fuente) => (
              <li key={fuente.id}><strong>[{fuente.id}] {fuente.title}</strong>{fuente.heading ? ` · ${fuente.heading}` : ''}<p className="tenue pequeno">«{fuente.excerpt}…»</p></li>
            ))}
          </ol>
        </>
      )}
      <p className="tenue pequeno">Generado con IA solo a partir de tus documentos. Revísalo antes de usarlo.</p>
    </div>
  );
}

// Base de conocimiento personal (47): documentos privados y preguntas con citas. Detrás de una flag.
export default function BaseConocimiento() {
  const base = useDatos('/me/knowledge');
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState(null);
  const consulta = useEnvio();
  const borrado = useEnvio();

  async function preguntar(evento) {
    evento.preventDefault();
    setRespuesta(null);
    const resultado = await consulta.ejecutar(() => api.post('/me/knowledge/ask', { question: pregunta.trim() }));
    if (resultado) setRespuesta(resultado.data);
  }
  async function borrar(doc) {
    if (!(await confirmarAccion(`¿Borrar «${doc.title}» de tu base personal?`))) return;
    if (await borrado.ejecutar(() => api.delete(`/me/knowledge/documents/${doc.id}`))) { anunciar('Documento borrado.'); base.recargar(); }
  }

  if (base.cargando && !base.datos) return <Cargando texto="Cargando tu base personal…" />;
  if (base.error) return <MensajeError error={base.error} />;
  if (!base.datos.enabled) {
    return (
      <>
        <h1>Mi base de conocimiento</h1>
        <Aviso>Esta función todavía no está activada en la plataforma. Cuando se active, podrás guardar tus documentos y hacerles preguntas con IA.</Aviso>
      </>
    );
  }
  const { documents: documentos, usage: uso } = base.datos;

  return (
    <>
      <h1>Mi base de conocimiento</h1>
      <p className="tenue">Solo tú ves estos documentos: nadie de tu institución ni de la plataforma los consulta. Las preguntas usan la IA con tu cuota diaria y solo leen los fragmentos que responden a ellas.</p>
      <BarraProgreso valor={Math.round((uso.chars / uso.limits.caracteresTotales) * 100)} etiqueta="Espacio usado"
        textoValor={`${miles(uso.chars)} de ${miles(uso.limits.caracteresTotales)} caracteres en ${uso.documents} de ${uso.limits.documentos} documentos`} tono="azul" />

      <section className="tarjeta" aria-labelledby="titulo-preguntar">
        <h2 id="titulo-preguntar">Preguntar a mis documentos</h2>
        {documentos.length === 0 ? <p className="tenue">Agrega un documento para poder preguntarle.</p> : (
          <form onSubmit={preguntar}>
            <Campo etiqueta="Tu pregunta" valor={pregunta} alCambiar={setPregunta} required minLength={3} maxLength={500} />
            {consulta.enviando && <BarraProgreso valor={null} etiqueta="Buscando en tus documentos" estado="Buscando fragmentos y preparando la respuesta…" />}
            <MensajeError error={consulta.error} />
            <button type="submit" className="boton" disabled={consulta.enviando || pregunta.trim().length < 3}>Preguntar</button>
          </form>
        )}
        {respuesta && <Respuesta respuesta={respuesta} />}
      </section>

      <section className="tarjeta" aria-labelledby="titulo-documentos">
        <h2 id="titulo-documentos">Mis documentos</h2>
        <MensajeError error={borrado.error} />
        {documentos.length === 0 && <EstadoVacio titulo="Tu base está vacía" ilustracion="libro" detalle="Pega un texto o sube un PDF, DOCX, TXT o MD." />}
        {documentos.length > 0 && (
          <ul className="lista-simple">
            {documentos.map((doc) => (
              <li key={doc.id}>
                <span><strong>{doc.title}</strong><span className="tenue pequeno"> · {doc.source === 'file' ? doc.fileName : 'Texto pegado'} · {miles(doc.chars)} caracteres · {fechaHora(doc.createdAt)}</span></span>
                <button type="button" className="enlace-boton pequeno peligro" onClick={() => borrar(doc)}>Borrar <span className="solo-lector">{doc.title}</span></button>
              </li>
            ))}
          </ul>
        )}
        <h3>Agregar un documento</h3>
        <AgregarDocumento alAgregar={base.recargar} />
      </section>
    </>
  );
}
