import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import Confirmaciones from '../src/Componentes/Confirmaciones.jsx';
import { api } from '../src/services/api.js';
import { confirmarAccion } from '../src/services/confirmacion.js';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Confirmaciones', () => {
  it('cancelar o escapar no envía la eliminación; aceptar sí la envía', async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 204 });
    vi.stubGlobal('fetch', fetch);
    render(<Confirmaciones><button onClick={() => api.delete('/comments/1')}>Borrar comentario</button></Confirmaciones>);
    fireEvent.click(screen.getByRole('button', { name: 'Borrar comentario' }));
    expect(await screen.findByRole('dialog', { name: 'Confirmar acción' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar comentario' }));
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar comentario' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(fetch.mock.calls[0][1].method).toBe('DELETE');
  });

  it('devuelve la decisión de cierre de sesión sin ejecutar acciones al cancelar', async () => {
    const accion = vi.fn();
    render(<Confirmaciones><button onClick={async () => { if (await confirmarAccion('¿Deseas cerrar sesión?')) accion(); }}>Salir</button></Confirmaciones>);
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(accion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(accion).toHaveBeenCalledOnce());
  });
});
