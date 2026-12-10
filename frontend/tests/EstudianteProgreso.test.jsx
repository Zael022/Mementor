import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import EstudianteProgreso from '../src/Pages/EstudianteProgreso.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', () => ({ api: { get: vi.fn() } }));
afterEach(cleanup);

it('descarta los resultados de cursos anteriores y permite reintentar', async () => {
  const peticiones = [];
  api.get.mockImplementation((ruta) => {
    if (ruta.startsWith('/courses')) return Promise.resolve({ data: [{ id: 1, title: 'Curso A' }, { id: 2, title: 'Curso B' }] });
    return new Promise((resolver, rechazar) => peticiones.push({ ruta, resolver, rechazar }));
  });
  const responder = async (lote, texto) => {
    await waitFor(() => expect(peticiones.length).toBeGreaterThanOrEqual(lote + 3));
    await act(async () => {
    peticiones.slice(lote, lote + 3).forEach(({ ruta, resolver }) => {
      const datos = ruta.includes('/mastery') ? [{ topicId: 1, topicTitle: 'Dominio ' + texto }]
        : ruta.includes('/attempts') ? [{ attemptId: 1, assessmentTitle: 'Intento ' + texto }]
        : [{ id: 1, topic: { title: 'Consejo ' + texto } }];
      resolver({ data: datos });
    });
    });
  };
  render(<MemoryRouter><EstudianteProgreso /></MemoryRouter>);
  const selector = await screen.findByLabelText('Curso');
  await responder(0, 'A anterior');
  expect(screen.getByText('Consejo A anterior')).toBeTruthy();
  fireEvent.change(selector, { target: { value: '2' } });
  expect(screen.queryByText('Consejo A anterior')).toBeNull();
  expect(screen.queryByText('Intento A anterior')).toBeNull();
  expect(screen.getByText('Cargando recomendaciones…')).toBeTruthy();
  fireEvent.change(selector, { target: { value: '1' } });
  await responder(6, 'A vigente');
  await responder(3, 'B tardío');
  expect(screen.getByText('Consejo A vigente')).toBeTruthy();
  expect(screen.getByText('Intento A vigente')).toBeTruthy();
  expect(screen.queryByText('Consejo B tardío')).toBeNull();
  expect(screen.queryByText('Intento B tardío')).toBeNull();
  fireEvent.change(selector, { target: { value: '2' } });
  await waitFor(() => expect(peticiones).toHaveLength(12));
  const recomendacion = peticiones.slice(9).find(({ ruta }) => ruta.includes('/recommendations'));
  await act(async () => { recomendacion.rechazar(new Error('Sin conexión')); });
  expect(screen.queryByText('Aún no hay recomendaciones para este curso.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await waitFor(() => expect(peticiones).toHaveLength(13));
  await act(async () => { peticiones.at(-1).resolver({ data: [] }); });
  expect(screen.getByText('Aún no hay recomendaciones para este curso.')).toBeTruthy();
});
