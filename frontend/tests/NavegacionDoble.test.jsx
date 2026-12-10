import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { BrowserRouter, Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from '../src/Componentes/Layout.jsx';
import BarraProgreso from '../src/Componentes/BarraProgreso.jsx';
import BotonesHistorial from '../src/Componentes/BotonesHistorial.jsx';
import { GrupoMenus, ListaMenu, OpcionMenu } from '../src/Componentes/MenuDesplegableAnimado.jsx';

const estado = vi.hoisted(() => ({ usuario: { id: 41, role: 'student', displayName: 'Ana Prueba' }, cerrarSesion: null }));
vi.mock('../src/context/SesionContext.jsx', () => ({
  useSesion: () => ({ usuario: estado.usuario, cerrarSesion: estado.cerrarSesion }),
}));
// Las clases del menú salen de /courses; aquí, una clase ficticia de prueba.
vi.mock('../src/hooks/useDatos.js', () => ({
  useDatos: (ruta) => (ruta === '/courses?limit=100'
    ? { datos: [{ id: 5, title: 'Álgebra de prueba' }], cargando: false, error: null }
    : { datos: null, cargando: false, error: null }),
}));

beforeEach(() => {
  localStorage.clear();
  // Sin animaciones en las pruebas: los valores llegan al instante.
  document.documentElement.setAttribute('data-movimiento', 'reducido');
  estado.usuario = { id: 41, role: 'student', displayName: 'Ana Prueba' };
  estado.cerrarSesion = vi.fn(async () => true);
});
afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-movimiento'); });

function mostrar(ruta) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<h1>Página</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('barra doble (componentes 01, 03, 04, 05 y 13)', () => {
  it('muestra los módulos del rol y abre el de la página actual con la clase desplegada', () => {
    mostrar('/estudiante/cursos/5?seccion=trabajo');
    const modulos = screen.getByRole('navigation', { name: 'Módulos' });
    expect(within(modulos).getAllByRole('button').map((boton) => boton.getAttribute('aria-label'))).toEqual(['Principal', 'Clases', 'Recursos', 'Inteligencia artificial']);
    expect(within(modulos).getByRole('button', { name: 'Clases' }).getAttribute('aria-pressed')).toBe('true');

    const menu = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(within(menu).getByRole('heading', { name: 'Clases que cursas' })).toBeTruthy();
    const seccion = within(menu).getByRole('link', { name: 'Trabajo en clase' });
    expect(seccion.getAttribute('aria-current')).toBe('page');
    expect(seccion.getAttribute('href')).toBe('/estudiante/cursos/5?seccion=trabajo');
    // Solo una opción marcada: la sección, no la clase que la contiene.
    expect(within(menu).getAllByRole('link').filter((enlace) => enlace.getAttribute('aria-current') === 'page')).toHaveLength(1);

    const chevron = within(menu).getByRole('button', { name: 'Ocultar secciones de Álgebra de prueba' });
    expect(chevron.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(chevron);
    expect(within(menu).getByRole('button', { name: 'Mostrar secciones de Álgebra de prueba' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('cambia de módulo sin navegar y solo ofrece enlaces del rol', () => {
    mostrar('/estudiante/inicio');
    fireEvent.click(screen.getByRole('button', { name: 'Recursos' }));
    const menu = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(within(menu).getByRole('link', { name: 'Biblioteca' }).getAttribute('href')).toBe('/biblioteca');
    expect(within(menu).queryByRole('link', { name: 'Usuarios' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Recursos' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('pliega, oculta y recupera la navegación, y lo recuerda solo para esa persona', () => {
    const { unmount } = mostrar('/estudiante/inicio');
    const marco = document.querySelector('.barra-lateral-marco');
    fireEvent.click(screen.getByRole('button', { name: 'Plegar panel' }));
    expect(marco.hasAttribute('data-plegada')).toBe(true);
    expect(marco.hasAttribute('inert')).toBe(true);
    expect(JSON.parse(localStorage.getItem('mentor:navegacion:41')).estado).toBe('compacta');

    fireEvent.click(screen.getByRole('button', { name: 'Contraer navegación' }));
    expect(document.querySelector('.riel-marco').hasAttribute('data-plegada')).toBe(true);
    // Con todo oculto, la cuenta pasa a la cabecera y el botón para recuperar sigue ahí.
    expect(document.querySelector('.cabecera .boton-perfil')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expandir navegación' }));
    expect(document.querySelector('.riel-marco').hasAttribute('data-plegada')).toBe(false);
    expect(JSON.parse(localStorage.getItem('mentor:navegacion:41')).estado).toBe('compacta');
    unmount();

    // Otra cuenta en el mismo navegador empieza con la navegación completa.
    estado.usuario = { id: 42, role: 'student', displayName: 'Beto Prueba' };
    mostrar('/estudiante/inicio');
    expect(document.querySelector('.barra-lateral-marco').hasAttribute('data-plegada')).toBe(false);
  });

  it('en modo compacto cada módulo abre su menú flotante con enlaces reales', () => {
    localStorage.setItem('mentor:navegacion:41', JSON.stringify({ estado: 'compacta', visible: 'compacta' }));
    mostrar('/estudiante/inicio');
    fireEvent.click(screen.getByRole('button', { name: 'Recursos' }));
    const lista = screen.getByRole('menu', { name: 'Recursos' });
    expect(within(lista).getByRole('menuitem', { name: 'Biblioteca' }).getAttribute('href')).toBe('/biblioteca');
  });

  it('el menú de la cuenta muestra nombre y rol, y cierra sesión con la acción real', async () => {
    mostrar('/estudiante/inicio');
    fireEvent.click(screen.getByRole('button', { name: 'Tu cuenta: Ana Prueba' }));
    expect(within(document.querySelector('.menu-animado')).getByText('Estudiante')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' })); });
    expect(estado.cerrarSesion).toHaveBeenCalledTimes(1);
  });
});

describe('menú desplegable con transformación (componente 12)', () => {
  function Menus() {
    return (
      <MemoryRouter>
        <GrupoMenus etiqueta="Pruebas" menus={[
          { id: 'uno', etiqueta: 'Primero', boton: 'Primero', contenido: <ListaMenu etiqueta="Lista uno"><OpcionMenu to="/a">Opción A</OpcionMenu><OpcionMenu to="/b">Opción B</OpcionMenu></ListaMenu> },
          { id: 'dos', etiqueta: 'Segundo', boton: 'Segundo', contenido: <ListaMenu etiqueta="Lista dos"><OpcionMenu to="/c">Opción C</OpcionMenu></ListaMenu> },
        ]} />
        <button type="button">Fuera</button>
      </MemoryRouter>
    );
  }

  it('abre con el teclado, recorre opciones y pasa al menú vecino en el mismo contenedor', () => {
    render(<Menus />);
    const primero = screen.getByRole('button', { name: 'Primero' });
    fireEvent.keyDown(primero, { key: 'ArrowDown' });
    expect(primero.getAttribute('aria-expanded')).toBe('true');
    const panel = document.querySelector('.menu-animado');
    expect(document.activeElement.textContent).toBe('Opción A');
    fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' });
    expect(document.activeElement.textContent).toBe('Opción B');
    fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' });
    expect(document.activeElement.textContent).toBe('Opción A');

    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Segundo' }).getAttribute('aria-expanded')).toBe('true');
    expect(primero.getAttribute('aria-expanded')).toBe('false');
    // Es el mismo contenedor: se transforma en lugar de cerrarse y abrirse otro.
    expect(document.querySelector('.menu-animado')).toBe(panel);
    expect(screen.getByRole('menu', { name: 'Lista dos' })).toBeTruthy();
  });

  it('se cierra con Escape devolviendo el foco y con un clic fuera', async () => {
    render(<Menus />);
    const segundo = screen.getByRole('button', { name: 'Segundo' });
    fireEvent.click(segundo);
    await act(async () => { fireEvent.keyDown(document.activeElement, { key: 'Escape' }); await new Promise(requestAnimationFrame); });
    expect(segundo.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(segundo);

    fireEvent.click(segundo);
    expect(segundo.getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Fuera' }));
    expect(segundo.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('barra de progreso (componente 52)', () => {
  it('limita el valor real a 0–100 y lo anuncia de forma coherente', () => {
    const { rerender } = render(<BarraProgreso valor={140} etiqueta="Avance" mostrarPorcentaje />);
    const barra = screen.getByRole('progressbar', { name: 'Avance' });
    expect(barra.getAttribute('aria-valuenow')).toBe('100');
    expect(barra.getAttribute('aria-valuetext')).toBe('100 %');
    rerender(<BarraProgreso valor={-5} etiqueta="Avance" mostrarPorcentaje />);
    expect(barra.getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByText('0 %')).toBeTruthy();
  });

  it('sin porcentaje real usa el modo indeterminado con estado en texto', () => {
    render(<BarraProgreso valor={null} etiqueta="Carga del archivo" estado="Subiendo…" />);
    const barra = screen.getByRole('progressbar', { name: 'Carga del archivo' });
    expect(barra.hasAttribute('aria-valuenow')).toBe(false);
    expect(barra.getAttribute('aria-valuetext')).toBe('Subiendo…');
    expect(barra.getAttribute('aria-busy')).toBe('true');
  });

  it('dentro de una tarjeta es una imagen con texto', () => {
    render(<BarraProgreso valor={40} etiqueta="Avance del curso" decorativa />);
    expect(screen.getByRole('img', { name: 'Avance del curso: 40 %' })).toBeTruthy();
  });
});

describe('retroceso y avance reales (componente 13)', () => {
  it('se activan según el historial del navegador', async () => {
    window.history.replaceState({ idx: 0 }, '', '/inicio');
    sessionStorage.clear();
    render(<BrowserRouter><BotonesHistorial /><Link to="/otra">Ir</Link></BrowserRouter>);
    expect(screen.getByRole('button', { name: 'Atrás' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Adelante' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('link', { name: 'Ir' }));
    expect(screen.getByRole('button', { name: 'Atrás' }).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Adelante' }).disabled).toBe(true);
  });
});
