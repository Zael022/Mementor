import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Aviso, Cargando, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import MarcoPublico from '../Componentes/MarcoPublico.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { MODALIDADES, NIVELES, textoPrecio } from '../utils/catalogo.js';

const opciones = (mapa, todos) => [{ valor: '', texto: todos }, ...Object.entries(mapa).map(([valor, texto]) => ({ valor, texto }))];
const PRECIOS = { free: 'Gratis', paid: 'Con precio' };
const ETIQUETA_FILTRO = { level: (valor) => `Nivel ${NIVELES[valor]?.toLowerCase()}`, modality: (valor) => MODALIDADES[valor], price: (valor) => PRECIOS[valor], language: (valor) => (valor === 'en' ? 'En inglés' : 'En español') };

// Parte J4: lo que la persona necesita saber sobre la búsqueda con IA, sin rodeos.
const AVISOS_IA = {
  login: 'Inicia sesión con tu cuenta personal para buscar con IA. Mientras tanto, mostramos coincidencias por texto.',
  not_configured: 'La búsqueda con IA no está disponible: mostramos coincidencias por texto.',
  unavailable: 'La búsqueda con IA no respondió: mostramos coincidencias por texto.',
  limit: 'Llegaste al límite de búsquedas con IA de hoy: mostramos coincidencias por texto.',
};

function Tarjeta({ curso }) {
  return (
    <li className="tarjeta tarjeta-catalogo">
      <h2><Link to={`/catalogo/${curso.id}`}>{curso.title}</Link></h2>
      <p className="tenue pequeno">{curso.institution}</p>
      <p>{curso.summary}</p>
      {curso.explanation && <p className="explicacion-busqueda"><strong>{curso.explanationSource === 'ai' ? 'Por qué aparece: ' : ''}</strong>{curso.explanation}</p>}
      <p className="etiquetas-catalogo">
        <span>{NIVELES[curso.level]}</span><span>{MODALIDADES[curso.modality]}</span>
        <span>{curso.selfPaced ? 'A tu ritmo' : `Inicia ${curso.startDate}`}</span>
        {curso.seatsLeft !== null && curso.seatsLeft !== undefined && <span>{curso.seatsLeft === 0 ? 'Sin cupos' : `${curso.seatsLeft} cupos`}</span>}
      </p>
      <p className="precio-catalogo">{textoPrecio(curso.priceAmount, curso.currency)}</p>
    </li>
  );
}

// Partes J2 y J4: catálogo público. Sin búsqueda, lista las fichas; con búsqueda, la técnica híbrida
// (la IA entiende la consulta y explica, pero los cursos salen siempre de la base). No hay cursos de ejemplo.
export default function Catalogo() {
  const [filtros, setFiltros] = useState({ q: '', level: '', modality: '', price: '' });
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const buscando = Boolean(filtros.q);
  const consulta = new URLSearchParams(Object.entries({ ...filtros, ...(buscando ? {} : { page: pagina }) }).filter(([, valor]) => valor)).toString();
  const catalogo = useDatos(buscando ? `/catalog/search?${consulta}` : `/catalog?${consulta}`);
  const cambiar = (campo) => (valor) => { setPagina(1); setFiltros((previo) => ({ ...previo, [campo]: valor })); };
  const filtrando = Object.values(filtros).some(Boolean);
  // Al cambiar entre lista y búsqueda, los datos anteriores siguen un instante: se usan solo si tienen la forma esperada.
  const resultado = buscando && catalogo.datos && !Array.isArray(catalogo.datos) ? catalogo.datos : null;
  const cursos = buscando ? resultado?.results : (Array.isArray(catalogo.datos) ? catalogo.datos : undefined);
  const sugeridos = Object.entries(resultado?.ai?.suggestedFilters ?? {}).filter(([clave]) => clave in filtros);

  return (
    <MarcoPublico titulo="Catálogo de cursos">
      <h1>Catálogo de cursos abiertos</h1>
      <p className="tenue">Cursos que las instituciones abren al público. Para matricularte necesitas una cuenta personal.</p>
      <form className="filtros-catalogo" role="search" onSubmit={(evento) => { evento.preventDefault(); cambiar('q')(texto.trim()); }}>
        <Campo etiqueta="Buscar" tipo="search" valor={texto} alCambiar={setTexto} placeholder="Ej.: quiero aprender a hacer páginas web" />
        <Campo etiqueta="Nivel" tipo="select" valor={filtros.level} alCambiar={cambiar('level')} opciones={opciones(NIVELES, 'Todos')} />
        <Campo etiqueta="Modalidad" tipo="select" valor={filtros.modality} alCambiar={cambiar('modality')} opciones={opciones(MODALIDADES, 'Todas')} />
        <Campo etiqueta="Precio" tipo="select" valor={filtros.price} alCambiar={cambiar('price')} opciones={[{ valor: '', texto: 'Todos' }, ...Object.entries(PRECIOS).map(([valor, nombre]) => ({ valor, texto: nombre }))]} />
        <button type="submit" className="boton secundario">Buscar</button>
      </form>

      {buscando && resultado && (
        <div className="estado-busqueda" aria-live="polite">
          {resultado.ai.used
            ? <p className="tenue pequeno">Búsqueda con IA{resultado.ai.keywords.length ? `: entendimos «${resultado.ai.keywords.join(', ')}»` : ''}. Los cursos salen del catálogo real.</p>
            : AVISOS_IA[resultado.ai.status] && <p className="tenue pequeno">{AVISOS_IA[resultado.ai.status]}</p>}
          {sugeridos.length > 0 && (
            <p className="acciones">
              <span className="pequeno">Filtros sugeridos:</span>
              {sugeridos.map(([clave, valor]) => (
                <button key={clave} type="button" className="boton secundario pequeno" onClick={() => cambiar(clave)(valor)}>Aplicar «{ETIQUETA_FILTRO[clave](valor)}»</button>
              ))}
            </p>
          )}
          <button type="button" className="enlace-tactil" onClick={() => { setTexto(''); cambiar('q')(''); }}>Ver todo el catálogo</button>
        </div>
      )}

      {catalogo.cargando && !catalogo.datos && <Cargando forma="tarjetas" />}
      <MensajeError error={catalogo.error} />
      {cursos?.length === 0 && (buscando && resultado?.hint
        ? <Aviso>{resultado.hint}</Aviso>
        : (
          <EstadoVacio ilustracion="busqueda" titulo={filtrando ? 'No hay cursos con esos filtros' : 'Aún no hay cursos abiertos'}
            detalle={filtrando ? 'Prueba con otra búsqueda o quita algún filtro.' : 'Cuando una institución publique un curso para el público, aparecerá aquí.'} />
        ))}
      {cursos?.length > 0 && <ul className="rejilla-catalogo">{cursos.map((curso) => <Tarjeta key={curso.id} curso={curso} />)}</ul>}
      {!buscando && <Paginacion meta={catalogo.meta} pagina={pagina} alCambiar={setPagina} />}
    </MarcoPublico>
  );
}
