import { useState } from 'react';
import { Link } from 'react-router-dom';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, MensajeError } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { ESTADOS_FICHA, textoPrecio } from '../utils/catalogo.js';

// Parte J2: fichas del catálogo de la institución; por defecto, las que esperan revisión.
export default function AdminCatalogo() {
  const [estado, setEstado] = useState('pending');
  const fichas = useDatos(`/institution/catalog-listings${estado ? `?status=${estado}` : ''}`);
  return (
    <>
      <h1>Catálogo público</h1>
      <p className="tenue">Los docentes proponen la ficha de sus cursos públicos y tú decides qué se publica. <Link to="/catalogo">Ver el catálogo como el público</Link></p>
      <Campo etiqueta="Mostrar" tipo="select" valor={estado} alCambiar={setEstado}
        opciones={[{ valor: '', texto: 'Todas' }, ...Object.entries(ESTADOS_FICHA).map(([valor, texto]) => ({ valor, texto }))]} />
      {fichas.cargando && !fichas.datos && <Cargando />}
      <MensajeError error={fichas.error} />
      {fichas.datos?.length === 0 && <EstadoVacio ilustracion="libro" titulo={estado === 'pending' ? 'No hay fichas por revisar' : 'No hay fichas'} detalle="Para abrir un curso al público, márcalo como público en su pestaña «Catálogo público»." />}
      {fichas.datos?.length > 0 && (
        <table className="tabla">
          <thead><tr><th scope="col">Curso</th><th scope="col">Estado</th><th scope="col">Precio</th><th scope="col">Actualizada</th></tr></thead>
          <tbody>
            {fichas.datos.map((ficha) => (
              <tr key={ficha.id}>
                <td><Link to={`/admin/cursos/${ficha.course.id}/catalogo`}>{ficha.course.title}</Link></td>
                <td>{ESTADOS_FICHA[ficha.status]}</td>
                <td>{textoPrecio(ficha.priceAmount, ficha.currency)}</td>
                <td>{new Date(ficha.updatedAt).toLocaleDateString('es-CR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
