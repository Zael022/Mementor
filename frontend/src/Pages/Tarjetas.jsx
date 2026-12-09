import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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

// Notas de repaso del FSRS (las mismas del repaso por temas).
const NOTAS = [
  { valor: 1, texto: 'Otra vez', ayuda: 'No la recordé' },
  { valor: 2, texto: 'Difícil', ayuda: 'Me costó' },
  { valor: 3, texto: 'Bien', ayuda: 'La recordé' },
  { valor: 4, texto: 'Fácil', ayuda: 'Sin esfuerzo' },
];
const ESTADO = { new: 'Nueva', due: 'Para hoy', scheduled: 'Programada' };

// Repaso: una tarjeta a la vez; primero se piensa la respuesta y luego se muestra.
function Repaso({ deckId, alTerminar }) {
  const pendientes = useDatos(`/me/flashcards/due${deckId ? `?deckId=${deckId}` : ''}`);
  const [indice, setIndice] = useState(0);
  const [mostrada, setMostrada] = useState(false);
  const [hechas, setHechas] = useState(0);
  const { enviando, error, ejecutar } = useEnvio();
  const boton = useRef(null);
  const tarjetas = pendientes.datos?.cards ?? [];
  const actual = tarjetas[indice];
  useEffect(() => { boton.current?.focus(); }, [indice, mostrada]);

  async function calificar(nota) {
    const respuesta = await ejecutar(() => api.post(`/me/flashcards/${actual.id}/review`, { grade: nota }));
    if (!respuesta) return;
    const dias = respuesta.data.scheduledDays;
    anunciar(`Vuelve en ${dias} ${dias === 1 ? 'día' : 'días'}.`);
    setHechas((valor) => valor + 1);
    setMostrada(false);
    setIndice((valor) => valor + 1);
  }

  if (pendientes.cargando && !pendientes.datos) return <Cargando texto="Preparando el repaso…" />;
  if (pendientes.error) return <MensajeError error={pendientes.error} />;
  if (!actual) {
    return (
      <section className="tarjeta repaso-tarjetas" aria-labelledby="titulo-repaso">
        <h2 id="titulo-repaso">{hechas ? '¡Repaso terminado!' : 'No hay tarjetas para hoy'}</h2>
        <p>{hechas ? `Repasaste ${hechas} ${hechas === 1 ? 'tarjeta' : 'tarjetas'}. Cada una volverá cuando convenga repasarla.` : 'Vuelve más tarde o agrega tarjetas nuevas.'}</p>
        <button ref={boton} type="button" className="boton" onClick={alTerminar}>Volver a mis mazos</button>
      </section>
    );
  }
  return (
    <section className="tarjeta repaso-tarjetas" aria-labelledby="titulo-repaso">
      <h2 id="titulo-repaso">Repaso</h2>
      <BarraProgreso valor={Math.round((indice / tarjetas.length) * 100)} etiqueta="Avance del repaso" textoValor={`${indice} de ${tarjetas.length} tarjetas`} />
      <div className={`cara-tarjeta ${mostrada ? 'volteada' : ''}`}>
        <p className="cara-etiqueta">Pregunta</p>
        <p className="cara-texto">{actual.front}</p>
        {mostrada && (
          <>
            <p className="cara-etiqueta">Respuesta</p>
            <p className="cara-texto" role="status">{actual.back}</p>
          </>
        )}
        {actual.aiGenerated && <span className="chip-ia">Propuesta por IA</span>}
      </div>
      <MensajeError error={error} />
      {!mostrada ? (
        <button ref={boton} type="button" className="boton" onClick={() => setMostrada(true)}>Mostrar la respuesta</button>
      ) : (
        <div className="acciones notas-repaso" role="group" aria-label="¿Qué tan bien la recordaste?">
          {NOTAS.map((nota, posicion) => (
            <button key={nota.valor} ref={posicion === 2 ? boton : undefined} type="button" className={`boton ${nota.valor === 3 ? '' : 'secundario'}`} disabled={enviando} onClick={() => calificar(nota.valor)}>
              {nota.texto}<span className="solo-lector">: {nota.ayuda}</span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="enlace-boton" onClick={alTerminar}>Salir del repaso</button>
    </section>
  );
}

// Propuestas de la IA a partir de un texto propio: la persona elige cuáles guardar.
function GenerarConIa({ deckId, alGuardar }) {
  const apuntes = useDatos('/me/notes');
  const base = useDatos('/me/knowledge');
  const [fuente, setFuente] = useState('note');
  const [noteId, setNoteId] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [texto, setTexto] = useState('');
  const [cantidad, setCantidad] = useState('8');
  const [propuestas, setPropuestas] = useState(null);
  const [elegidas, setElegidas] = useState(new Set());
  const [aviso, setAviso] = useState(null);
  const generar = useEnvio();
  const guardar = useEnvio();
  const notas = apuntes.datos ?? [];
  const documentos = base.datos?.enabled ? base.datos.documents : [];
  const fuentes = [
    { valor: 'note', texto: 'Uno de mis apuntes' },
    ...(base.datos?.enabled ? [{ valor: 'document', texto: 'Un documento de mi base personal' }] : []),
    { valor: 'text', texto: 'Un texto que pego aquí' },
  ];

  async function pedir(evento) {
    evento.preventDefault();
    setAviso(null); setPropuestas(null);
    const cuerpo = { count: Number(cantidad), ...(fuente === 'note' ? { noteId: Number(noteId) } : fuente === 'document' ? { documentId: Number(documentId) } : { text: texto.trim() }) };
    const respuesta = await generar.ejecutar(() => api.post('/me/flashcards/generate', cuerpo));
    if (!respuesta) return;
    if (respuesta.data.status !== 'completed') { setAviso(respuesta.data.message); return; }
    setPropuestas(respuesta.data.cards);
    setElegidas(new Set(respuesta.data.cards.map((_, indice) => indice)));
    if (respuesta.data.truncated) setAviso('El texto era largo: solo se usaron los primeros 12 000 caracteres.');
  }
  async function guardarElegidas() {
    const cards = propuestas.filter((_, indice) => elegidas.has(indice)).map((card) => ({ ...card, aiGenerated: true }));
    if (await guardar.ejecutar(() => api.post(`/me/flashcards/decks/${deckId}/cards`, { cards }))) {
      anunciar(`${cards.length} ${cards.length === 1 ? 'tarjeta guardada' : 'tarjetas guardadas'}.`); setPropuestas(null); alGuardar();
    }
  }
  const alternar = (indice) => setElegidas((previo) => { const nuevo = new Set(previo); if (nuevo.has(indice)) nuevo.delete(indice); else nuevo.add(indice); return nuevo; });
  const listo = fuente === 'note' ? Boolean(noteId) : fuente === 'document' ? Boolean(documentId) : texto.trim().length >= 80;

  return (
    <details className="tarjeta generar-tarjetas">
      <summary>Crear tarjetas con IA</summary>
      <p className="tenue pequeno">La IA solo usa el texto que elijas y descartamos las tarjetas que no se apoyan en él. Revisa y elige cuáles guardar.</p>
      <form onSubmit={pedir}>
        <Campo etiqueta="Desde" tipo="select" valor={fuente} alCambiar={setFuente} opciones={fuentes} />
        {fuente === 'note' && (notas.length
          ? <Campo etiqueta="Apunte" tipo="select" valor={noteId} alCambiar={setNoteId} opciones={[{ valor: '', texto: 'Elige un apunte' }, ...notas.map((nota) => ({ valor: String(nota.id), texto: nota.title }))]} />
          : <p className="tenue">No tienes apuntes. Escríbelos en <Link to="/mi-espacio">Mi espacio</Link> o pega un texto.</p>)}
        {fuente === 'document' && <Campo etiqueta="Documento" tipo="select" valor={documentId} alCambiar={setDocumentId} opciones={[{ valor: '', texto: 'Elige un documento' }, ...documentos.map((doc) => ({ valor: String(doc.id), texto: doc.title }))]} />}
        {fuente === 'text' && <Campo etiqueta="Texto" tipo="textarea" filas={6} valor={texto} alCambiar={setTexto} maxLength={12000} ayuda={`Mínimo 80 caracteres (${texto.trim().length} escritos). No pegues datos personales.`} />}
        <Campo etiqueta="Cuántas tarjetas (máximo)" tipo="number" min={1} max={20} valor={cantidad} alCambiar={setCantidad} />
        {generar.enviando && <BarraProgreso valor={null} etiqueta="Creando tarjetas" estado="La IA está leyendo el texto…" />}
        <MensajeError error={generar.error} />
        {aviso && <Aviso>{aviso}</Aviso>}
        <button type="submit" className="boton secundario" disabled={!listo || generar.enviando}>Proponer tarjetas</button>
      </form>
      {propuestas && (
        <div className="propuestas-tarjetas">
          <h3>Propuestas ({elegidas.size} de {propuestas.length} elegidas)</h3>
          <ul>
            {propuestas.map((card, indice) => (
              <li key={card.front}>
                <label className="opcion-diagnostico">
                  <input type="checkbox" checked={elegidas.has(indice)} onChange={() => alternar(indice)} />
                  <span><strong>{card.front}</strong><br />{card.back}</span>
                </label>
              </li>
            ))}
          </ul>
          <MensajeError error={guardar.error} />
          <button type="button" className="boton" disabled={!elegidas.size || guardar.enviando} onClick={guardarElegidas}>Guardar las elegidas</button>
        </div>
      )}
    </details>
  );
}

// Una tarjeta del mazo: se puede editar o quitar.
function FilaTarjeta({ card, alCambiar }) {
  const [editando, setEditando] = useState(false);
  const [frente, setFrente] = useState(card.front);
  const [reverso, setReverso] = useState(card.back);
  const { enviando, error, ejecutar } = useEnvio();
  async function guardar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.patch(`/me/flashcards/${card.id}`, { front: frente.trim(), back: reverso.trim() }))) { setEditando(false); alCambiar(); }
  }
  async function quitar() {
    if (!(await confirmarAccion(`¿Quitar la tarjeta «${card.front}»?`))) return;
    if (await ejecutar(() => api.delete(`/me/flashcards/${card.id}`))) alCambiar();
  }
  if (editando) {
    return (
      <li className="fila-tarjeta">
        <form onSubmit={guardar}>
          <Campo etiqueta="Pregunta" valor={frente} alCambiar={setFrente} required maxLength={400} />
          <Campo etiqueta="Respuesta" tipo="textarea" filas={2} valor={reverso} alCambiar={setReverso} required maxLength={800} />
          <MensajeError error={error} />
          <div className="acciones">
            <button type="submit" className="boton pequeno" disabled={enviando}>Guardar</button>
            <button type="button" className="boton secundario pequeno" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li className="fila-tarjeta">
      <div>
        <p><strong>{card.front}</strong></p>
        <p>{card.back}</p>
        <p className="tenue pequeno">
          {ESTADO[card.status]}{card.status === 'scheduled' && card.dueAt ? `: ${fechaHora(card.dueAt)}` : ''}
          {card.recallPct !== null ? ` · recuerdo estimado ${card.recallPct} %` : ''}
          {card.aiGenerated && <span className="chip-ia">Propuesta por IA</span>}
        </p>
      </div>
      <div className="acciones">
        <button type="button" className="enlace-boton pequeno" onClick={() => setEditando(true)}>Editar <span className="solo-lector">{card.front}</span></button>
        <button type="button" className="enlace-boton pequeno peligro" onClick={quitar}>Quitar <span className="solo-lector">{card.front}</span></button>
      </div>
      <MensajeError error={error} />
    </li>
  );
}

// Un mazo abierto: sus tarjetas, agregar a mano y crear con IA.
function Mazo({ id, alVolver, alRepasar, alCambiar }) {
  const mazo = useDatos(`/me/flashcards/decks/${id}`);
  const [frente, setFrente] = useState('');
  const [reverso, setReverso] = useState('');
  const { enviando, error, ejecutar } = useEnvio();
  const recargar = () => { mazo.recargar(); alCambiar(); };

  async function agregar(evento) {
    evento.preventDefault();
    if (await ejecutar(() => api.post(`/me/flashcards/decks/${id}/cards`, { cards: [{ front: frente.trim(), back: reverso.trim() }] }))) {
      setFrente(''); setReverso(''); anunciar('Tarjeta agregada.'); recargar();
    }
  }
  async function borrar() {
    if (!(await confirmarAccion(`¿Borrar el mazo «${mazo.datos.title}» y sus ${mazo.datos.cards.length} tarjetas?`))) return;
    if (await ejecutar(() => api.delete(`/me/flashcards/decks/${id}`))) { alCambiar(); alVolver(); }
  }

  if (mazo.cargando && !mazo.datos) return <Cargando />;
  if (mazo.error) return <MensajeError error={mazo.error} />;
  const pendientes = mazo.datos.cards.filter((card) => card.status !== 'scheduled').length;
  return (
    <>
      <p><button type="button" className="enlace-boton" onClick={alVolver}>← Mis mazos</button></p>
      <h2>{mazo.datos.title}</h2>
      <div className="acciones">
        <button type="button" className="boton" disabled={!pendientes} onClick={() => alRepasar(id)}>Repasar este mazo ({pendientes})</button>
        <button type="button" className="enlace-boton peligro" onClick={borrar}>Borrar el mazo</button>
      </div>
      <GenerarConIa deckId={id} alGuardar={recargar} />
      <section className="tarjeta" aria-labelledby="titulo-nueva-tarjeta">
        <h3 id="titulo-nueva-tarjeta">Agregar una tarjeta</h3>
        <form onSubmit={agregar}>
          <Campo etiqueta="Pregunta o concepto" valor={frente} alCambiar={setFrente} required maxLength={400} />
          <Campo etiqueta="Respuesta" tipo="textarea" filas={2} valor={reverso} alCambiar={setReverso} required maxLength={800} />
          <MensajeError error={error} />
          <button type="submit" className="boton secundario" disabled={enviando || !frente.trim() || !reverso.trim()}>Agregar</button>
        </form>
      </section>
      {mazo.datos.cards.length === 0 ? <p className="tenue">Este mazo todavía no tiene tarjetas.</p> : (
        <ul className="lista-tarjetas-estudio">
          {mazo.datos.cards.map((card) => <FilaTarjeta key={card.id} card={card} alCambiar={recargar} />)}
        </ul>
      )}
    </>
  );
}

// Página de tarjetas de estudio: mazos privados y repaso espaciado.
export default function Tarjetas() {
  const mazos = useDatos('/me/flashcards/decks');
  const [abierto, setAbierto] = useState(null);
  const [repaso, setRepaso] = useState(null);
  const [titulo, setTitulo] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  async function crear(evento) {
    evento.preventDefault();
    const respuesta = await ejecutar(() => api.post('/me/flashcards/decks', { title: titulo.trim() }));
    if (respuesta) { setTitulo(''); mazos.recargar(); setAbierto(respuesta.data.id); }
  }

  const totalPendientes = (mazos.datos ?? []).reduce((suma, mazo) => suma + mazo.due, 0);
  return (
    <>
      <h1>Tarjetas de estudio</h1>
      <p className="tenue">Tus mazos son privados. Cada tarjeta vuelve cuando conviene repasarla (repaso espaciado).</p>
      {repaso !== null && <Repaso deckId={repaso || null} alTerminar={() => { setRepaso(null); mazos.recargar(); }} />}
      {repaso === null && abierto && <Mazo id={abierto} alVolver={() => setAbierto(null)} alRepasar={setRepaso} alCambiar={mazos.recargar} />}
      {repaso === null && !abierto && (
        <>
          {mazos.cargando && !mazos.datos && <Cargando />}
          <MensajeError error={mazos.error} />
          {totalPendientes > 0 && <button type="button" className="boton" onClick={() => setRepaso(0)}>Repasar todo lo de hoy ({totalPendientes})</button>}
          {mazos.datos?.length === 0 && <EstadoVacio titulo="Todavía no tienes mazos" ilustracion="libro" detalle="Crea un mazo y agrega tarjetas a mano o con IA desde tus apuntes." />}
          {mazos.datos?.length > 0 && (
            <ul className="rejilla mazos">
              {mazos.datos.map((mazo) => (
                <li key={mazo.id} className="tarjeta mazo-item">
                  <h2><button type="button" className="enlace-boton" onClick={() => setAbierto(mazo.id)}>{mazo.title}</button></h2>
                  <p className="tenue">{mazo.cards} {mazo.cards === 1 ? 'tarjeta' : 'tarjetas'} · {mazo.due} para hoy</p>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={crear} className="tarjeta">
            <Campo etiqueta="Nombre del mazo nuevo" valor={titulo} alCambiar={setTitulo} required maxLength={120} />
            <MensajeError error={error} />
            <button type="submit" className="boton secundario" disabled={enviando || !titulo.trim()}>Crear mazo</button>
          </form>
        </>
      )}
    </>
  );
}
