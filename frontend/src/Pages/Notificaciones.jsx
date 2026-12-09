import { useEffect, useRef, useState } from 'react';
import { useNotificaciones } from '../context/NotificacionesContext.jsx';
import { confirmarAccion } from '../services/confirmacion.js';
import { Campana } from '../Componentes/EnlaceNotificaciones.jsx';

function fechaVisible(fecha) {
  const valor = new Date(fecha);
  return Number.isNaN(valor.getTime()) ? '' : valor.toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Notificaciones() {
  const { visibles, pendientes, cargando, error, guardado, marcar, marcarTodas, ocultar, restaurar } = useNotificaciones();
  const [filtro, setFiltro] = useState('todas');
  const [ultimo, setUltimo] = useState(null);
  const timer = useRef(null);
  const tabs = useRef({});
  useEffect(() => () => clearTimeout(timer.current), []);
  const lista = filtro === 'todas' ? visibles : visibles.filter((aviso) => !aviso.leida);
  async function quitar(aviso) {
    if (!await confirmarAccion('¿Deseas ocultar esta notificación en este navegador?')) return;
    ocultar(aviso.id); setUltimo(aviso.id); clearTimeout(timer.current);
    timer.current = setTimeout(() => setUltimo(null), 6000);
  }
  function tecla(evento) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const siguiente = evento.key === 'Home' ? 'todas' : evento.key === 'End' ? 'no-leidas' : filtro === 'todas' ? 'no-leidas' : 'todas';
    setFiltro(siguiente); tabs.current[siguiente]?.focus();
  }
  return <div className="notificaciones-pagina"><h1>Notificaciones</h1><p className="tenue">Novedades recientes de tus cursos.</p>
    <section className="notificaciones-centro" aria-label="Centro de notificaciones">
      <div className="notificaciones-cabecera"><div className="notificaciones-titulo"><span className="notificaciones-campana"><Campana /></span><div><h2>Notificaciones</h2><p>Novedades de cursos y recordatorios.</p></div></div><button type="button" className="notificaciones-marcar" disabled={!pendientes || cargando || error} onClick={marcarTodas}>✓✓ Marcar todas como leídas</button></div>
      <div className="notificaciones-filtros" role="tablist" aria-label="Filtrar notificaciones">{[['todas', 'Todas', visibles.length], ['no-leidas', 'No leídas', pendientes]].map(([id, texto, numero]) => <button type="button" key={id} ref={(el) => { tabs.current[id] = el; }} role="tab" id={`notificaciones-tab-${id}`} aria-selected={filtro === id} aria-controls="notificaciones-lista" tabIndex={filtro === id ? 0 : -1} onClick={() => setFiltro(id)} onKeyDown={tecla}>{texto} <span>{numero}</span></button>)}</div>
      <div role="tabpanel" id="notificaciones-lista" aria-labelledby={`notificaciones-tab-${filtro}`}>
        {cargando ? <p role="status">Cargando notificaciones…</p> : error ? <p role="alert">No se pudieron cargar las notificaciones. Inténtalo de nuevo más tarde.</p> : lista.length === 0 ? <p className="notificaciones-vacio">{filtro === 'todas' ? 'No hay novedades disponibles.' : 'No tienes notificaciones sin leer.'}</p> : <ul className="notificaciones-lista">{lista.map((aviso) => <li key={aviso.id} className={aviso.leida ? '' : 'no-leida'}><span className="notificaciones-avatar" aria-hidden="true">✦</span><div className="notificaciones-texto"><strong>{aviso.titulo}</strong>{!aviso.leida && <span className="notificaciones-punto" aria-label="No leída" />}<p>{aviso.detalle}</p><small>{aviso.curso}</small></div><div className="notificaciones-acciones"><time dateTime={aviso.fecha}>{fechaVisible(aviso.fecha)}</time><div><button type="button" onClick={() => marcar(aviso.id, !aviso.leida)} aria-label={`${aviso.leida ? 'Marcar como no leída' : 'Marcar como leída'}: ${aviso.titulo}`} title={aviso.leida ? 'Marcar como no leída' : 'Marcar como leída'}>{aviso.leida ? '✉' : '✓'}</button><button type="button" onClick={() => quitar(aviso)} aria-label={`Ocultar: ${aviso.titulo}`} title="Ocultar">×</button></div></div></li>)}</ul>}
      </div>
      {ultimo && <div className="notificaciones-deshacer" role="status">Notificación ocultada. <button type="button" onClick={() => { restaurar(ultimo); setUltimo(null); clearTimeout(timer.current); }}>Deshacer</button></div>}
      <p className="notificaciones-nota">Se muestran hasta 50 avisos recientes de tus cursos. Los estados de leído y oculto se guardan solo en este navegador.</p>
      {!guardado && <p role="alert">No se pudo guardar el estado en este navegador; se perderá al recargar.</p>}
    </section>
  </div>;
}
