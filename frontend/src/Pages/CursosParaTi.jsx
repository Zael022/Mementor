import { useState } from 'react';
import { Link } from 'react-router-dom';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { MODALIDADES, NIVELES, textoPrecio } from '../utils/catalogo.js';

export default function CursosParaTi() {
  const [pagina, setPagina] = useState(1);
  const recurso = useDatos(`/me/catalog-recommendations?page=${pagina}`);
  const result = recurso.datos;
  return <>
    <h1>Cursos para ti</h1>
    <p>Estas sugerencias usan tus intereses y los datos publicados en el catálogo. Puedes ver todos los cursos o cambiar tus respuestas.</p>
    <p><Link to="/aprendiz/preferencias">Editar preferencias</Link> · <Link to="/catalogo">Ver catálogo completo</Link></p>
    {recurso.cargando && !result && <Cargando forma="tarjetas" />}
    <MensajeError error={recurso.error} />
    {result?.reason === 'preferences_missing' && <EstadoVacio titulo="Cuéntanos qué te interesa" detalle="Responde las preguntas para recibir sugerencias." />}
    {result?.reason === 'accessibility_unavailable' && <EstadoVacio titulo="Aún no podemos filtrar por accesibilidad" detalle="El catálogo todavía no registra estas características. Puedes consultar el catálogo o cambiar tus preferencias." />}
    {result?.reason === 'no_matches' && <EstadoVacio titulo="No encontramos coincidencias" detalle="Prueba ampliar tus filtros o explorar el catálogo completo." />}
    {result?.data?.length > 0 && <ul className="rejilla-catalogo">{result.data.map((curso) => <li key={curso.id} className="tarjeta tarjeta-catalogo">
      <h2><Link to={`/catalogo/${curso.id}`}>{curso.title}</Link></h2>
      <p className="tenue">{curso.institution}</p><p>{curso.summary}</p>
      <p>{NIVELES[curso.level]} · {MODALIDADES[curso.modality]} · {textoPrecio(curso.priceAmount, curso.currency)}</p>
      <h3>Por qué aparece</h3><ul>{curso.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </li>)}</ul>}
    {result?.meta && <Paginacion meta={result.meta} pagina={pagina} alCambiar={setPagina} />}
    {result?.limitations?.map((item) => <p className="tenue pequeno" key={item}>{item}</p>)}
  </>;
}
