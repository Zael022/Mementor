import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAuditoria from '../src/Pages/AdminAuditoria.jsx';

const estado = vi.hoisted(() => ({ rutas: [] }));
vi.mock('../src/services/api.js', () => ({
  api: {
    get: vi.fn((ruta) => {
      estado.rutas.push(ruta);
      if (ruta === '/audit-logs/filters') {
        return Promise.resolve({ data: { actions: ['material.permission_granted', 'payment.failed'], resourceTypes: ['material'], actors: [{ id: 5, displayName: 'Profe Uno' }] } });
      }
      return Promise.resolve({
        data: [
          { id: 2, action: 'material.permission_granted', resourceType: 'material', resourceId: 4, actor: { id: 5, displayName: 'Profe Uno' }, outcome: 'success', createdAt: '2026-12-09T15:00:00Z' },
          { id: 1, action: 'payment.failed', resourceType: 'payment', resourceId: 8, actor: null, outcome: 'failure', createdAt: '2026-12-08T15:00:00Z' },
        ],
        meta: { page: 1, totalPages: 1, total: 2 },
      });
    }),
  },
}));

beforeEach(() => { estado.rutas = []; });
afterEach(cleanup);

describe('Bitácora de actividad', () => {
  it('muestra la línea de tiempo por día con acción legible y resultado', async () => {
    render(<AdminAuditoria />);
    const dias = await screen.findAllByRole('region');
    expect(dias).toHaveLength(2);
    expect(within(dias[0]).getByText('cambió un permiso de material')).toBeTruthy();
    expect(within(dias[1]).getByText('Fallido')).toBeTruthy();
    expect(within(dias[1]).getByText('Sistema')).toBeTruthy();
  });

  it('los filtros arman la consulta y se pueden quitar', async () => {
    render(<AdminAuditoria />);
    await screen.findByRole('option', { name: 'Profe Uno' });
    fireEvent.change(screen.getByLabelText('Acción'), { target: { value: 'material.' } });
    fireEvent.change(screen.getByLabelText('Persona'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Resultado'), { target: { value: 'failure' } });
    await waitFor(() => expect(estado.rutas.at(-1)).toBe('/audit-logs?page=1&limit=25&action=material.&actorId=5&outcome=failure'));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    await waitFor(() => expect(estado.rutas.at(-1)).toBe('/audit-logs?page=1&limit=25'));
  });
});
