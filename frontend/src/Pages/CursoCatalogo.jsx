import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EncabezadoCurso from '../Componentes/EncabezadoCurso.jsx';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useSesion } from '../context/SesionContext.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { ESTADOS_FICHA, MODALIDADES, NIVELES } from '../utils/catalogo.js';

const VACIA = {
  summary: '', description: '', objectives: '', targetAudience: '', requirements: '', modality: 'virtual', campusId: '', language: 'es', level: 'beginner',
  selfPaced: true, startDate: '', endDate: '', durationHours: '', capacity: '', priceAmount: '0', currency: 'CRC', refundPolicy: '',
};
const aOpciones = (mapa) => Object.entries(mapa).map(([valor, texto]) => ({ valor, texto }));
const numero = (valor) => (valor === '' || valor === null ? null : Number(valor));

// Del formulario (texto) a lo que espera el servidor.
function aCuerpo(f) {
  return {
    summary: f.summary, description: f.description, objectives: f.objectives, targetAudience: f.targetAudience, requirements: f.requirements || null,
    modality: f.modality, campusId: f.modality === 'virtual' ? null : numero(f.campusId), language: f.language, level: f.level, selfPaced: f.selfPaced,
    startDate: f.selfPaced ? null : f.startDate || null, endDate: f.selfPaced ? null : f.endDate || null,
    durationHours: numero(f.durationHours), capacity: numero(f.capacity), priceAmount: Number(f.priceAmount || 0), currency: f.currency, refundPolicy: f.refundPolicy || null,
  };
}

// Parte J2: ficha pública del curso. El docente la propone; la administración marca el curso como público y la publica.
export default function CursoCatalogo() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const esAdmin = usuario.role === 'institution_admin';
  const curso = useDatos(`/courses/${id}`);
  const estado = useDatos(`/courses/${id}/listing`);
  const sedes = useDatos('/campuses');
  const [formulario, setFormulario] = useState(VACIA);
  const [nota, setNota] = useState('');
  const [mensaje, setMensaje] = useState('');
  const { enviando, error, ejecutar } = useEnvio();

  const ficha = estado.datos?.listing;
  useEffect(() => {
    if (!ficha) return;
    setFormulario(Object.fromEntries(Object.keys(VACIA).map((campo) => [campo, ficha[campo] === null || ficha[campo] === undefined ? VACIA[campo] : (typeof ficha[campo] === 'boolean' ? ficha[campo] : String(ficha[campo]))])));
  }, [ficha]);

  if ((curso.cargando && !curso.datos) || (estado.cargando && !estado.datos)) return <Cargando />;
  if (curso.error) return <MensajeError error={curso.error} />;
  const publico = estado.datos?.audience === 'public';
  const cambiar = (campo) => (valor) => setFormulario((previo) => ({ ...previo, [campo]: valor }));

  async function accion(llamada, texto) {
    setMensaje('');
    if (await ejecutar(llamada)) { setMensaje(texto); estado.recargar(); curso.recargar(); }
  }
  const guardar = (evento) => { evento.preventDefault(); accion(() => api.put(`/courses/${id}/listing`, aCuerpo(formulario)), 'Ficha guardada.'); };
  const revisar = (decision) => accion(() => api.post(`/courses/${id}/listing/review`, { decision, ...(nota ? { note: nota } : {}) }), {
    publish: 'La ficha está publicada en el catálogo.', reject: 'Se pidió al docente que haga cambios.', unpublish: 'La ficha salió del catálogo.',
  }[decision]);

  return (
    <>
      <EncabezadoCurso curso={curso.datos} />
      <h2>Catálogo público</h2>
      <MensajeError error={error || estado.error} />
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}

      <section className="tarjeta">
        <h3>Público del curso</h3>
        <p>{publico
          ? 'Este curso es para el público: las personas se matriculan desde el catálogo con su cuenta personal. No recibe matrículas de tu institución.'
          : 'Este curso es interno: solo para personas de tu institución. Para el público, crea un curso aparte y márcalo como público.'}</p>
        {esAdmin && (
          <button type="button" className="boton secundario" disabled={enviando}
            onClick={() => accion(() => api.put(`/courses/${id}/audience`, { audience: publico ? 'internal' : 'public' }), publico ? 'El curso volvió a ser interno.' : 'El curso ahora es público.')}>
            {publico ? 'Volver a curso interno' : 'Marcar como curso público'}
          </button>
        )}
        {!esAdmin && !publico && <p className="tenue pequeno">Solo la administración puede marcar un curso como público.</p>}
      </section>

      {publico && (
        <form className="tarjeta" onSubmit={guardar}>
          <h3>Ficha del curso {ficha && <span className="pildora">{ESTADOS_FICHA[ficha.status]}</span>}</h3>
          {ficha?.status === 'rejected' && ficha.reviewNote && <Aviso tipo="error">Cambios pedidos: {ficha.reviewNote}</Aviso>}
          {ficha?.status === 'hidden' && <Aviso tipo="error">La plataforma ocultó esta ficha: {ficha.hiddenReason}</Aviso>}
          {ficha?.status === 'published' && !esAdmin && <Aviso>Si cambias la ficha, sale del catálogo hasta que la administración la revise de nuevo.</Aviso>}
          <Campo etiqueta="Resumen (una o dos frases)" valor={formulario.summary} alCambiar={cambiar('summary')} maxLength={300} required />
          <Campo etiqueta="Descripción" tipo="textarea" valor={formulario.description} alCambiar={cambiar('description')} filas={6} required />
          <Campo etiqueta="Objetivos de aprendizaje" tipo="textarea" valor={formulario.objectives} alCambiar={cambiar('objectives')} required />
          <Campo etiqueta="Para quién es" valor={formulario.targetAudience} alCambiar={cambiar('targetAudience')} maxLength={300} required />
          <Campo etiqueta="Requisitos (opcional)" tipo="textarea" valor={formulario.requirements} alCambiar={cambiar('requirements')} filas={3} />
          <div className="fila-campos">
            <Campo etiqueta="Modalidad" tipo="select" valor={formulario.modality} alCambiar={cambiar('modality')} opciones={aOpciones(MODALIDADES)} />
            {formulario.modality !== 'virtual' && (
              <Campo etiqueta="Sede" tipo="select" valor={formulario.campusId} alCambiar={cambiar('campusId')} required
                opciones={[{ valor: '', texto: 'Elige una sede' }, ...(sedes.datos || []).map((sede) => ({ valor: String(sede.id), texto: sede.name }))]} />
            )}
            <Campo etiqueta="Nivel" tipo="select" valor={formulario.level} alCambiar={cambiar('level')} opciones={aOpciones(NIVELES)} />
            <Campo etiqueta="Idioma" tipo="select" valor={formulario.language} alCambiar={cambiar('language')} opciones={[{ valor: 'es', texto: 'Español' }, { valor: 'en', texto: 'Inglés' }]} />
          </div>
          <label className="casilla">
            <input type="checkbox" checked={formulario.selfPaced} onChange={(evento) => cambiar('selfPaced')(evento.target.checked)} />
            <span>A tu ritmo (sin fechas)</span>
          </label>
          {!formulario.selfPaced && (
            <div className="fila-campos">
              <Campo etiqueta="Fecha de inicio" tipo="date" valor={formulario.startDate} alCambiar={cambiar('startDate')} required />
              <Campo etiqueta="Fecha de fin (opcional)" tipo="date" valor={formulario.endDate} alCambiar={cambiar('endDate')} />
            </div>
          )}
          <div className="fila-campos">
            <Campo etiqueta="Duración estimada en horas (opcional)" tipo="number" min={1} valor={formulario.durationHours} alCambiar={cambiar('durationHours')} />
            <Campo etiqueta="Cupo (vacío = sin límite)" tipo="number" min={1} valor={formulario.capacity} alCambiar={cambiar('capacity')} />
            <Campo etiqueta="Precio (0 = gratis)" tipo="number" min={0} step="0.01" valor={formulario.priceAmount} alCambiar={cambiar('priceAmount')} />
            <Campo etiqueta="Moneda" tipo="select" valor={formulario.currency} alCambiar={cambiar('currency')} opciones={[{ valor: 'CRC', texto: 'Colones (CRC)' }, { valor: 'USD', texto: 'Dólares (USD)' }]} />
          </div>
          {Number(formulario.priceAmount) > 0 && (
            <>
              <Campo etiqueta="Política de reembolso" tipo="textarea" valor={formulario.refundPolicy} alCambiar={cambiar('refundPolicy')} filas={3} required />
              <p className="tenue pequeno">Los cursos con precio se muestran en el catálogo, pero la matrícula con pago llega en la siguiente etapa.</p>
            </>
          )}
          <div className="acciones">
            <button type="submit" className="boton" disabled={enviando}>Guardar ficha</button>
            {ficha && ['draft', 'rejected'].includes(ficha.status) && !esAdmin && (
              <button type="button" className="boton secundario" disabled={enviando} onClick={() => accion(() => api.post(`/courses/${id}/listing/submit`), 'Ficha enviada a revisión.')}>Enviar a revisión</button>
            )}
          </div>
        </form>
      )}

      {publico && esAdmin && ficha && ficha.status !== 'hidden' && (
        <section className="tarjeta">
          <h3>Revisión</h3>
          {curso.datos.status !== 'published' && <Aviso>Publica el curso antes de mostrarlo en el catálogo.</Aviso>}
          <Campo etiqueta="Nota para el docente (obligatoria si pides cambios)" tipo="textarea" valor={nota} alCambiar={setNota} filas={2} maxLength={500} />
          <div className="acciones">
            {ficha.status !== 'published' && <button type="button" className="boton" disabled={enviando} onClick={() => revisar('publish')}>Publicar en el catálogo</button>}
            {ficha.status === 'pending' && <button type="button" className="boton secundario" disabled={enviando} onClick={() => revisar('reject')}>Pedir cambios</button>}
            {ficha.status === 'published' && <button type="button" className="boton secundario" disabled={enviando} onClick={() => revisar('unpublish')}>Quitar del catálogo</button>}
          </div>
        </section>
      )}
    </>
  );
}
