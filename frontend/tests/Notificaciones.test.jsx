import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import Confirmaciones from '../src/Componentes/Confirmaciones.jsx';
import { NotificacionesProvider } from '../src/context/NotificacionesContext.jsx';
import Notificaciones from '../src/Pages/Notificaciones.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', () => ({ api: { get: vi.fn() } }));
const avisos = [{ id: '9', titulo: 'Nueva tarea', detalle: 'Fracciones', curso: 'Matemática', fecha: '2026-01-01T12:00:00Z' }];
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });
function vista(id = 1) { return <Confirmaciones><NotificacionesProvider key={id} usuario={{ id }}><Notificaciones /></NotificacionesProvider></Confirmaciones>; }

describe('Notificaciones de cursos', () => {
  it('carga avisos reales, guarda la lectura por usuario y permite ocultar y deshacer', async () => {
    api.get.mockResolvedValue({ data: avisos });
    const componente = render(vista());
    expect(await screen.findByText('Fracciones')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída: Nueva tarea' }));
    expect(JSON.parse(localStorage.getItem('mentor.notificaciones.v1.1')).leidas).toEqual(['9']);
    componente.unmount();
    const otra = render(vista());
    expect(await screen.findByRole('button', { name: 'Marcar como no leída: Nueva tarea' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar: Nueva tarea' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Fracciones')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar: Nueva tarea' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByText('Fracciones')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.getByText('Fracciones')).toBeTruthy();
    otra.rerender(vista(2));
    expect(await screen.findByRole('button', { name: 'Marcar como leída: Nueva tarea' })).toBeTruthy();
  });

  it('muestra un error cuando no se puede consultar la bandeja', async () => {
    api.get.mockRejectedValue(new Error('sin conexión'));
    render(vista());
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron cargar');
  });

  it('pausa las consultas en segundo plano y actualiza al volver', async () => {
    vi.useFakeTimers();
    let oculta = false;
    const visibilidad = vi.spyOn(document, 'hidden', 'get').mockImplementation(() => oculta);
    api.get.mockResolvedValue({ data: [] });
    try {
      render(vista());
      await act(async () => {});
      expect(api.get).toHaveBeenCalledTimes(1);
      oculta = true;
      fireEvent(document, new Event('visibilitychange'));
      await act(async () => { await vi.advanceTimersByTimeAsync(180000); });
      expect(api.get).toHaveBeenCalledTimes(1);
      oculta = false;
      await act(async () => { fireEvent(document, new Event('visibilitychange')); });
      expect(api.get).toHaveBeenCalledTimes(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(api.get).toHaveBeenCalledTimes(3);
    } finally {
      visibilidad.mockRestore();
      vi.useRealTimers();
    }
  });
});
