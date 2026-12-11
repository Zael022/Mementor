import { useEffect, useState } from 'react';
import Campo from '../Componentes/Campo.jsx';
import EstadoVacio from '../Componentes/EstadoVacio.jsx';
import { Cargando, Insignia, MensajeError, Paginacion } from '../Componentes/Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';

const ROLES = [
  { valor: '', texto: 'Todos' },
  { valor: 'platform_admin', texto: 'Plataforma' },
  { valor: 'institution_admin', texto: 'Dirección' },
  { valor: 'teacher', texto: 'Docente' },
  { valor: 'student', texto: 'Estudiante' },
  { valor: 'auditor', texto: 'Auditoría' },
  { valor: 'learner', texto: 'Aprendiz' },
];
const ESTADOS = [{ valor: '', texto: 'Todos' }, { valor: 'active', texto: 'Activas' }, { valor: 'invited', texto: 'Invitadas' }, { valor: 'disabled', texto: 'Deshabilitadas' }];
const nombreRol = (rol) => ROLES.find((opcion) => opcion.valor === rol)?.texto || rol;

// Fase 4a: búsqueda de cuentas en todas las instituciones, solo lectura y sin datos sensibles.
export default function PlataformaCuentas() {
  const instituciones = useDatos('/institutions?limit=100');
  const [busqueda, setBusqueda] = useState('');
  const [filtros, setFiltros] = useState({ q: '', role: '', status: '', institutionId: '' });
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const espera = setTimeout(() => { setFiltros((previo) => ({ ...previo, q: busqueda.trim() })); setPagina(1); }, 300);
    return () => clearTimeout(espera);
  }, [busqueda]);
  const consulta = new URLSearchParams({ page: String(pagina), limit: '25' });
  for (const [clave, valor] of Object.entries(filtros)) if (valor) consulta.set(clave, valor);
  const cuentas = useDatos(`/platform/accounts?${consulta}`);
  const filtrar = (clave) => (valor) => { setFiltros((previo) => ({ ...previo, [clave]: valor })); setPagina(1); };

  return (
    <>
      <h1>Cuentas</h1>
      <p className="tenue">Búsqueda en todas las instituciones para atender soporte. Solo lectura: cada institución administra sus propias cuentas.</p>
      <form className="fila-formulario filtros-cuentas" role="search" onSubmit={(evento) => evento.preventDefault()}>
        <Campo etiqueta="Nombre o correo" tipo="search" valor={busqueda} alCambiar={setBusqueda} maxLength={100} />
        <Campo etiqueta="Rol" tipo="select" valor={filtros.role} alCambiar={filtrar('role')} opciones={ROLES} />
        <Campo etiqueta="Estado" tipo="select" valor={filtros.status} alCambiar={filtrar('status')} opciones={ESTADOS} />
        <Campo etiqueta="Institución" tipo="select" valor={filtros.institutionId} alCambiar={filtrar('institutionId')}
          opciones={[{ valor: '', texto: 'Todas' }, ...(instituciones.datos || []).map((inst) => ({ valor: String(inst.id), texto: inst.name }))]} />
      </form>
      <MensajeError error={cuentas.error || instituciones.error} />
      {cuentas.cargando && !cuentas.datos && <Cargando forma="lista" />}
      {cuentas.datos?.length === 0 && <EstadoVacio titulo="Sin resultados" detalle="Ninguna cuenta coincide con los filtros." />}
      {cuentas.datos?.length > 0 && (
        <div className="tabla-contenedor">
          <table>
            <caption className="solo-lector">Cuentas encontradas: {cuentas.meta?.total ?? cuentas.datos.length}</caption>
            <thead><tr><th scope="col">Nombre</th><th scope="col">Correo</th><th scope="col">Rol</th><th scope="col">Institución</th><th scope="col">Estado</th><th scope="col">Alta</th></tr></thead>
            <tbody>
              {cuentas.datos.map((cuenta) => (
                <tr key={cuenta.id}>
                  <th scope="row">{cuenta.displayName}{cuenta.isDemo && <> <span className="insignia draft">Prueba</span></>}</th>
                  <td>{cuenta.email}</td>
                  <td>{nombreRol(cuenta.role)}</td>
                  <td>{cuenta.institution?.name || <span className="tenue">Sin institución</span>}</td>
                  <td><Insignia estado={cuenta.status} /></td>
                  <td>{new Date(cuenta.createdAt).toLocaleDateString('es')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacion meta={cuentas.meta} pagina={pagina} alCambiar={setPagina} />
    </>
  );
}
