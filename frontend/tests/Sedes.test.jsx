import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UbicacionClase from '../src/Componentes/UbicacionClase.jsx';
import Sedes from '../src/Pages/Sedes.jsx';
import { api } from '../src/services/api.js';
import { enlacesComoLlegar } from '../src/utils/mapas.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() } }));
const sesion = { usuario: { role: 'student' } };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));
// El mapa real (Leaflet) no corre en jsdom: se reemplaza y se anota cuándo se carga el módulo.
const estado = vi.hoisted(() => ({ mapaCargado: false }));
vi.mock('../src/Componentes/MapaLugar.jsx', () => {
  estado.mapaCargado = true;
  return { default: ({ etiqueta }) => <div role="region" aria-label={etiqueta}>mapa</div> };
});

const SEDE = {
  id: 1, name: 'Sede Central', address: 'Del parque 200 m norte, Puntarenas', latitude: 9.9763, longitude: -84.8384,
  openingHours: 'L a V, 7 a 17', phone: '2661-0000', accessNotes: 'Parqueo por la entrada sur.', directions: 'Entra por el portón norte.', photoUrl: null,
  buildings: [{ id: 2, campusId: 1, name: 'Edificio B', latitude: 9.977, longitude: -84.838, directions: 'A la derecha.', accessibility: { ramp: true, elevator: false, accessibleRestroom: true }, photoUrl: null }],
  classrooms: [{ id: 3, campusId: 1, buildingId: 2, name: 'Aula 204', floor: '2', capacity: 30, directions: null }],
};

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = { role: 'student' }; });
afterEach(cleanup);

describe('Cómo llegar', () => {
  it('arma los enlaces solo con el destino', () => {
    expect(enlacesComoLlegar({ latitude: 9.9763, longitude: -84.8384 })).toEqual({
      google: 'https://www.google.com/maps/dir/?api=1&destination=9.9763,-84.8384',
      waze: 'https://waze.com/ul?ll=9.9763,-84.8384&navigate=yes',
    });
  });

  it('las indicaciones de texto se ven sin el mapa', () => {
    const ubicacion = {
      label: 'Aula 204 · Edificio B · Sede Central', point: { latitude: 9.977, longitude: -84.838 },
      classroom: { name: 'Aula 204', floor: '2', directions: 'Segunda puerta.' },
      building: SEDE.buildings[0],
      campus: SEDE,
    };
    render(<UbicacionClase ubicacion={ubicacion} modalidad="in_person" conMapa={false} />);
    expect(screen.getByText('Entra por el portón norte.')).toBeTruthy();
    expect(screen.getByText('Segunda puerta.')).toBeTruthy();
    expect(screen.getByText(/rampa, baño accesible/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Mapa/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cómo llegar con Google Maps' }).getAttribute('href')).toContain('destination=9.977,-84.838');
  });
});

describe('Sedes', () => {
  it('estado vacío cuando la institución no tiene sedes', async () => {
    api.get.mockResolvedValue({ data: [] });
    render(<MemoryRouter><Sedes /></MemoryRouter>);
    expect(await screen.findByText('Sin sedes físicas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nueva sede' })).toBeNull();
  });

  it('el mapa se carga solo al pedirlo y la información está en texto', async () => {
    api.get.mockResolvedValue({ data: [SEDE] });
    render(<MemoryRouter><Sedes /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Sede Central' })).toBeTruthy();
    expect(screen.getByText('Del parque 200 m norte, Puntarenas')).toBeTruthy();
    expect(screen.getByText(/Aula 204/)).toBeTruthy();
    expect(estado.mapaCargado).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ver mapa' }));
    expect(await screen.findByRole('region', { name: 'Mapa de Sede Central' })).toBeTruthy();
    expect(estado.mapaCargado).toBe(true);
    expect(screen.queryByRole('button', { name: 'Editar sede' })).toBeNull();
  });

  it('la administración crea una sede escribiendo las coordenadas', async () => {
    sesion.usuario = { role: 'institution_admin' };
    api.get.mockResolvedValue({ data: [] });
    api.post.mockResolvedValue({ data: { id: 9 } });
    render(<MemoryRouter><Sedes /></MemoryRouter>);
    await screen.findByText('Sin sedes físicas');
    fireEvent.change(screen.getByLabelText('Nombre de la sede'), { target: { value: 'Sede Norte' } });
    fireEvent.change(screen.getByLabelText('Dirección escrita'), { target: { value: 'Frente a la iglesia' } });
    fireEvent.change(screen.getByLabelText('Latitud'), { target: { value: '10.1' } });
    fireEvent.change(screen.getByLabelText('Longitud'), { target: { value: '-84.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][0]).toBe('/campuses');
    expect(api.post.mock.calls[0][1]).toMatchObject({ name: 'Sede Norte', latitude: 10.1, longitude: -84.5 });
  });
});
