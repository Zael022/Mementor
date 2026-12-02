import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import MarcoPublico from '../Componentes/MarcoPublico.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { MODALIDADES, NIVELES, textoPrecio } from '../utils/catalogo.js';

const opciones = (mapa, todos) => [{ valor: '', texto: todos }, ...Object.entries(mapa).map(([valor, texto]) => ({ valor, texto }))];

// Parte J2: catálogo público de cursos abiertos. Se ve sin iniciar sesión; no hay cursos de ejemplo.
export default function Catalogo() {
  const [filtros, setFiltros] = useState({ q: '', level: '', modality: '', price: '' });
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const consulta = new URLSearchParams(Object.entries({ ...filtros, page: pagina }).filter(([, valor]) => valor)).toString();
  const catalogo = useDatos(`/catalog?${consulta}`);
  const cambiar = (campo) => (valor) => { setPagina(1); setFiltros((previo) => ({ ...previo, [campo]: valor })); };
  const filtrando = Object.values(filtros).some(Boolean);

  return (
    <MarcoPublico titulo="Catálogo de cursos">
      <h1>Catálogo de cursos abiertos</h1>
      <p className="tenue">Cursos que las instituciones abren al público. Para matricularte necesitas una cuenta personal.</p>
      <form className="filtros-catalogo" role="search" onSubmit={(evento) => { evento.preventDefault(); cambiar('q')(texto.trim()); }}>
        <Campo etiqueta="Buscar" tipo="search" valor={texto} alCambiar={setTexto} placeholder="Tema, curso o institución" />
        <Campo etiqueta="Nivel" tipo="select" valor={filtros.level} alCambiar={cambiar('level')} opciones={opciones(NIVELES, 'Todos')} />
        <Campo etiqueta="Modalidad" tipo="select" valor={filtros.modality} alCambiar={cambiar('modality')} opciones={opciones(MODALIDADES, 'Todas')} />
        <Campo etiqueta="Precio" tipo="select" valor={filtros.price} alCambiar={cambiar('price')} opciones={[{ valor: '', texto: 'Todos' }, { valor: 'free', texto: 'Gratis' }, { valor: 'paid', texto: 'Con precio' }]} />
        <button type="submit" className="boton secundario">Buscar</button>
      </form>

      {catalogo.cargando && !catalogo.datos && <Cargando forma="tarjetas" />}
      <MensajeError error={catalogo.error} />
      {catalogo.datos?.length === 0 && (
        <EstadoVacio ilustracion="busqueda" titulo={filtrando ? 'No hay cursos con esos filtros' : 'Aún no hay cursos abiertos'}
          detalle={filtrando ? 'Prueba con otra búsqueda o quita algún filtro.' : 'Cuando una institución publique un curso para el público, aparecerá aquí.'} />
      )}
      {catalogo.datos?.length > 0 && (
        <ul className="rejilla-catalogo">
          {catalogo.datos.map((curso) => (
            <li key={curso.id} className="tarjeta tarjeta-catalogo">
              <h2><Link to={`/catalogo/${curso.id}`}>{curso.title}</Link></h2>
              <p className="tenue pequeno">{curso.institution}</p>
              <p>{curso.summary}</p>
              <p className="etiquetas-catalogo">
                <span>{NIVELES[curso.level]}</span><span>{MODALIDADES[curso.modality]}</span>
                <span>{curso.selfPaced ? 'A tu ritmo' : `Inicia ${curso.startDate}`}</span>
                {curso.seatsLeft !== null && <span>{curso.seatsLeft === 0 ? 'Sin cupos' : `${curso.seatsLeft} cupos`}</span>}
              </p>
              <p className="precio-catalogo">{textoPrecio(curso.priceAmount, curso.currency)}</p>
            </li>
          ))}
        </ul>
      )}
      <Paginacion meta={catalogo.meta} pagina={pagina} alCambiar={setPagina} />
    </MarcoPublico>
  );
}
