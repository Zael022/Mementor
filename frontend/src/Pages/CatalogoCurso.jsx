import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Aviso, Cargando, MensajeError } from '../Componentes/Estados.jsx';
import MarcoPublico from '../Componentes/MarcoPublico.jsx';
import Markdown from '../Componentes/Markdown.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';
import { IDIOMAS, MODALIDADES, MOTIVOS, NIVELES, textoPrecio } from '../utils/catalogo.js';
import { enlacesComoLlegar } from '../utils/mapas.js';

// Parte J2: página pública de un curso. Muestra el temario (solo títulos) y la matrícula según la cuenta.
export default function CatalogoCurso() {
  const { id } = useParams();
  const navegar = useNavigate();
  const curso = useDatos(`/catalog/${id}`);
  const { enviando, error, ejecutar } = useEnvio();
  const [enviadoResponsable, setEnviadoResponsable] = useState(false);

  if (curso.cargando && !curso.datos) return <MarcoPublico titulo="Curso"><Cargando /></MarcoPublico>;
  if (curso.error) return <MarcoPublico titulo="Curso"><MensajeError error={curso.error} /><Link to="/catalogo">← Volver al catálogo</Link></MarcoPublico>;
  const datos = curso.datos;
  const { viewer } = datos;
  const llegar = datos.campus ? enlacesComoLlegar(datos.campus) : null;

  async function matricular() {
    if (await ejecutar(() => api.post(`/catalog/${id}/enroll`))) navegar(`/aprendiz/cursos/${datos.courseId}`);
  }

  // Parte J3: con precio se abre la página de pago; si es menor de edad, el enlace va a su persona responsable.
  async function pagar() {
    const respuesta = await ejecutar(() => api.post(`/catalog/${id}/checkout`));
    if (!respuesta) return;
    if (respuesta.data.sentToGuardian) setEnviadoResponsable(true);
    else {
      // La pasarela de pruebas vive en este mismo sitio; un proveedor real estaría en otro dominio.
      const destino = new URL(respuesta.data.checkoutUrl, window.location.origin);
      if (destino.origin === window.location.origin) navegar(destino.pathname);
      else window.location.assign(destino.href);
    }
  }

  return (
    <MarcoPublico titulo={datos.title}>
      <Link to="/catalogo" className="volver">← Volver al catálogo</Link>
      <article className="ficha-curso">
        <header className="tarjeta">
          <p className="tenue">{datos.institution}</p>
          <h1>{datos.title}</h1>
          <p>{datos.summary}</p>
          <ul className="etiquetas-catalogo">
            <li>{NIVELES[datos.level]}</li><li>{MODALIDADES[datos.modality]}</li><li>{IDIOMAS[datos.language] || datos.language}</li>
            <li>{datos.selfPaced ? 'A tu ritmo' : `Del ${datos.startDate}${datos.endDate ? ` al ${datos.endDate}` : ''}`}</li>
            {datos.durationHours && <li>{datos.durationHours} horas aprox.</li>}
            {datos.seatsLeft !== null && <li>{datos.seatsLeft === 0 ? 'Sin cupos' : `${datos.seatsLeft} de ${datos.capacity} cupos libres`}</li>}
          </ul>
          <p className="precio-catalogo">{textoPrecio(datos.priceAmount, datos.currency)}</p>

          <MensajeError error={error} />
          {viewer.enrolled && <Link className="boton" to={`/aprendiz/cursos/${datos.courseId}`}>Ir al curso</Link>}
          {viewer.canEnroll && !viewer.needsPayment && <button type="button" className="boton" onClick={matricular} disabled={enviando} aria-busy={enviando}>{enviando ? 'Matriculando…' : 'Matricularme'}</button>}
          {viewer.canEnroll && viewer.needsPayment && (enviadoResponsable
            ? <Aviso tipo="exito">Enviamos el enlace de pago a tu persona responsable. Cuando pague, quedarás matriculado.</Aviso>
            : (
              <>
                <button type="button" className="boton" onClick={pagar} disabled={enviando} aria-busy={enviando}>
                  {viewer.payer === 'guardian' ? 'Pedir el pago a mi persona responsable' : `Pagar ${textoPrecio(datos.priceAmount, datos.currency)}`}
                </button>
                <p className="tenue pequeno">{viewer.payer === 'guardian' ? 'Como eres menor de edad, le enviaremos el enlace de pago por correo.' : 'Pagas en una página aparte. La matrícula se activa cuando se confirma el pago.'}</p>
              </>
            ))}
          {!viewer.enrolled && !viewer.canEnroll && (
            <>
              <Aviso>{MOTIVOS[viewer.reason]}</Aviso>
              {viewer.reason === 'login' && <p><Link className="boton" to="/login">Iniciar sesión</Link> <Link className="boton secundario" to="/registro">Crear cuenta personal</Link></p>}
            </>
          )}
        </header>

        <section className="tarjeta">
          <h2>Sobre el curso</h2>
          <Markdown texto={datos.description} />
          <h3>Qué vas a lograr</h3>
          <Markdown texto={datos.objectives} />
          <h3>Para quién es</h3>
          <p>{datos.targetAudience}</p>
          {datos.requirements && <><h3>Requisitos</h3><Markdown texto={datos.requirements} /></>}
          {datos.teachers.length > 0 && <><h3>Docentes</h3><p>{datos.teachers.join(', ')}</p></>}
          {datos.refundPolicy && <><h3>Política de reembolso</h3><p>{datos.refundPolicy}</p></>}
        </section>

        {datos.campus && (
          <section className="tarjeta">
            <h2>Dónde</h2>
            <p><strong>{datos.campus.name}</strong><br />{datos.campus.address}</p>
            <p><a href={llegar.google} target="_blank" rel="noopener noreferrer">Cómo llegar con Google Maps</a> · <a href={llegar.waze} target="_blank" rel="noopener noreferrer">Cómo llegar con Waze</a></p>
          </section>
        )}

        <section className="tarjeta">
          <h2>Temario</h2>
          {datos.syllabus.length === 0 ? <p className="tenue">El temario todavía no está publicado.</p> : (
            <ol className="temario">
              {datos.syllabus.map((modulo, indice) => (
                <li key={`${indice}-${modulo.title}`}>
                  <strong>{modulo.title}</strong>
                  {modulo.topics.length > 0 && <ul>{modulo.topics.map((tema, i) => <li key={`${i}-${tema}`}>{tema}</li>)}</ul>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </article>
    </MarcoPublico>
  );
}
