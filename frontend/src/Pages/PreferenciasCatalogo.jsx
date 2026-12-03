import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import Mascota from '../Componentes/Mascota.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

const AREAS = [
  ['technology', 'Tecnología'], ['languages', 'Idiomas'], ['art', 'Arte'], ['business', 'Negocios'],
  ['science', 'Ciencias'], ['health', 'Salud'], ['trades', 'Oficios'], ['other', 'Otra cosa'],
];
const GOALS = [['work', 'Conseguir trabajo o mejorar en el actual'], ['business', 'Emprender'], ['education', 'Reforzar el colegio o la universidad'],
  ['exam', 'Prepararme para un examen'], ['hobby', 'Un pasatiempo o por gusto'], ['other', 'Otra meta']];
const TIMES = [['morning', 'Mañana'], ['afternoon', 'Tarde'], ['night', 'Noche'], ['weekend', 'Fines de semana']];
const ACCESS = [['subtitles', 'Subtítulos'], ['accessible_materials', 'Materiales accesibles']];
const options = (pairs) => pairs.map(([valor, texto]) => ({ valor, texto }));
const INITIAL = {
  interests: [], otherInterest: '', goal: 'hobby', levels: [], weeklyHours: 'unsure', schedules: [], modality: 'any', province: '', canton: '',
  budget: 'any', budgetAmount: null, budgetCurrency: 'CRC', language: 'es', certificate: false, accessibility: [],
};

function Checkboxes({ title, items, selected, onChange }) {
  return <fieldset className="grupo-opciones"><legend>{title}</legend><div className="segmentos">{items.map(([value, label]) => (
    <label key={value}><input type="checkbox" checked={selected.includes(value)} onChange={() => onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value])} /> {label}</label>
  ))}</div></fieldset>;
}

export default function PreferenciasCatalogo() {
  const recurso = useDatos('/me/catalog-preferences');
  const envio = useEnvio();
  const reenvio = useEnvio();
  const navegar = useNavigate();
  const [datos, setDatos] = useState(INITIAL);
  const [paso, setPaso] = useState(0);
  const [correoResponsable, setCorreoResponsable] = useState('');
  const [enviado, setEnviado] = useState(false);
  useEffect(() => { if (recurso.datos?.answers) setDatos({ ...INITIAL, ...recurso.datos.answers }); }, [recurso.datos]);
  const cambiar = (campo) => (valor) => setDatos((previo) => ({ ...previo, [campo]: valor }));
  const setAreas = (interests) => setDatos((previo) => ({ ...previo, interests,
    levels: interests.map((area) => previo.levels.find((item) => item.area === area) || { area, level: 'beginner' }) }));
  const nivel = (area, level) => setDatos((previo) => ({ ...previo, levels: previo.levels.map((item) => item.area === area ? { ...item, level } : item) }));

  async function guardar(evento) {
    evento.preventDefault();
    if (paso < 10) {
      if ((paso !== 1 || datos.interests.length > 0) && (paso !== 7 || datos.budget !== 'maximum' || (datos.budgetAmount !== null && datos.budgetAmount !== ''))) setPaso(paso + 1);
      return;
    }
    const body = { ...datos, budgetAmount: datos.budget === 'maximum' ? Number(datos.budgetAmount) : null };
    if (await envio.ejecutar(() => api.put('/me/catalog-preferences', body))) navegar('/aprendiz/cursos-para-ti');
  }
  async function saltar() {
    if (await envio.ejecutar(() => api.delete('/me/catalog-preferences'))) navegar('/catalogo');
  }
  async function reenviar(evento) {
    evento.preventDefault();
    if (await reenvio.ejecutar(() => api.post('/auth/guardian/resend', { guardianEmail: correoResponsable }))) setEnviado(true);
  }

  if (recurso.cargando && !recurso.datos) return <Cargando texto="Cargando tus preferencias…" />;
  if (recurso.error) return <MensajeError error={recurso.error} />;
  const puedeAvanzar = (paso !== 1 || datos.interests.length > 0) && (paso !== 7 || datos.budget !== 'maximum' || (datos.budgetAmount !== null && datos.budgetAmount !== ''));
  return (
    <section className="tarjeta preferencias-catalogo" aria-labelledby="titulo-preferencias-catalogo">
      <h1 id="titulo-preferencias-catalogo">¿Qué te gustaría aprender?</h1>
      <p aria-live="polite">Paso {paso + 1} de 11</p><progress value={paso + 1} max={11} aria-label={`Paso ${paso + 1} de 11`} />
      <form onSubmit={guardar}>
        {paso === 0 && <><h2>Antes de comenzar</h2><Mascota personaje="orbi" tamano="pequeno" mensaje="Puedes responder a tu ritmo." /><p>Te preguntaremos por intereses, metas y condiciones de estudio para sugerirte cursos. Puedes saltarlo, editar o borrar tus respuestas desde tu perfil. Solo tú puedes verlas.</p><p>Las necesidades de accesibilidad son opcionales. El catálogo no registra todavía esa información ni certificados u horarios.</p></>}
        {paso === 1 && <><Checkboxes title="Áreas que te interesan" items={AREAS} selected={datos.interests} onChange={setAreas} />
          {datos.interests.includes('other') && <Campo etiqueta="Otra cosa que te gustaría aprender" valor={datos.otherInterest} alCambiar={cambiar('otherInterest')} maxLength={200} />}</>}
        {paso === 2 && <Campo etiqueta="¿Cuál es tu meta principal?" tipo="select" valor={datos.goal} alCambiar={cambiar('goal')} opciones={options(GOALS)} />}
        {paso === 3 && <><h2>Tu experiencia en cada área</h2>{datos.interests.map((area) => <Campo key={area} etiqueta={`Nivel en ${AREAS.find((item) => item[0] === area)?.[1]}`} tipo="select"
          valor={datos.levels.find((item) => item.area === area)?.level || 'beginner'} alCambiar={(value) => nivel(area, value)} opciones={options([['beginner', 'Desde cero'], ['basic', 'Algo básico'], ['experienced', 'Con experiencia']])} />)}</>}
        {paso === 4 && <Campo etiqueta="Tiempo disponible por semana" tipo="select" valor={datos.weeklyHours} alCambiar={cambiar('weeklyHours')} opciones={options([['under2', 'Menos de 2 horas'], ['2to5', 'De 2 a 5 horas'], ['5to10', 'De 5 a 10 horas'], ['over10', 'Más de 10 horas'], ['unsure', 'No estoy seguro']])} />}
        {paso === 5 && <Checkboxes title="¿Qué horarios prefieres?" items={TIMES} selected={datos.schedules} onChange={cambiar('schedules')} />}
        {paso === 6 && <><Campo etiqueta="Modalidad" tipo="select" valor={datos.modality} alCambiar={cambiar('modality')} opciones={options([['any', 'Me da igual'], ['virtual', 'Virtual'], ['in_person', 'Presencial'], ['hybrid', 'Híbrida']])} />
          {(datos.modality === 'in_person' || datos.modality === 'hybrid') && <><Campo etiqueta="Provincia (opcional)" valor={datos.province} alCambiar={cambiar('province')} maxLength={100} /><Campo etiqueta="Cantón (opcional)" valor={datos.canton} alCambiar={cambiar('canton')} maxLength={100} /><p>Por ahora la ubicación no se usa para ordenar cursos.</p></>}</>}
        {paso === 7 && <><Campo etiqueta="Presupuesto" tipo="select" valor={datos.budget} alCambiar={cambiar('budget')} opciones={options([['any', 'Lo que sea necesario'], ['free', 'Solo gratis'], ['maximum', 'Hasta un monto']])} />
          {datos.budget === 'maximum' && <><Campo etiqueta="Monto máximo" tipo="number" min={0} max={100000000} step={0.01} valor={datos.budgetAmount ?? ''} alCambiar={cambiar('budgetAmount')} /><Campo etiqueta="Moneda" tipo="select" valor={datos.budgetCurrency} alCambiar={cambiar('budgetCurrency')} opciones={options([['CRC', 'Colones'], ['USD', 'Dólares']])} /><p>Se muestran cursos gratuitos y cursos en la moneda elegida; no se convierten precios.</p></>}</>}
        {paso === 8 && <Campo etiqueta="Idioma de los cursos" tipo="select" valor={datos.language} alCambiar={cambiar('language')} opciones={options([['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['any', 'Cualquier idioma']])} />}
        {paso === 9 && <Campo etiqueta="¿Te interesa obtener una constancia o certificado?" tipo="select" valor={datos.certificate ? 'yes' : 'no'} alCambiar={(value) => cambiar('certificate')(value === 'yes')} opciones={options([['no', 'No es necesario'], ['yes', 'Sí me interesa']])} />}
        {paso === 10 && <Checkboxes title="Necesidades de accesibilidad (opcional)" items={ACCESS} selected={datos.accessibility} onChange={cambiar('accessibility')} />}
        <div className="fila-formulario">
          {paso > 0 && <button type="button" className="boton secundario" onClick={() => setPaso(paso - 1)}>Anterior</button>}
          {paso < 10 ? <button key="siguiente" type="button" className="boton" disabled={!puedeAvanzar} onClick={(evento) => { evento.preventDefault(); setPaso(paso + 1); }}>Siguiente</button>
            : <button key="guardar" type="submit" className="boton" disabled={envio.enviando}>Guardar y ver cursos</button>}
        </div>
      </form>
      <MensajeError error={envio.error} />
      {['GUARDIAN_PENDING', 'GUARDIAN_POLICY_REQUIRED'].includes(envio.error?.code) && <form onSubmit={reenviar}>
        <Campo etiqueta="Correo de tu persona responsable" tipo="email" valor={correoResponsable} alCambiar={setCorreoResponsable} required />
        <button className="boton secundario" type="submit" disabled={reenvio.enviando}>Enviar solicitud de autorización</button>
        {enviado && <p role="status">Enviamos una solicitud de autorización.</p>}
        <MensajeError error={reenvio.error} />
      </form>}
      <p><button type="button" className="boton secundario" onClick={saltar} disabled={envio.enviando}>Prefiero buscar por mi cuenta y borrar estas respuestas</button></p>
      <Link to="/catalogo">Ver el catálogo completo</Link>
    </section>
  );
}
