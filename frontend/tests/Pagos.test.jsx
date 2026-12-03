import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminVentas from '../src/Pages/AdminVentas.jsx';
import AprendizPagos from '../src/Pages/AprendizPagos.jsx';
import PasarelaPruebas from '../src/Pages/PasarelaPruebas.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn() } }));
const sesion = { usuario: null };
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => sesion }));

const SESION = { merchant: 'Colegio Central', description: 'Fracciones', amount: 15000, currency: 'CRC', status: 'pending', testMode: true,
  testCards: [{ number: '4242 4242 4242 4242', result: 'aprobada' }, { number: '4000 0000 0000 0002', result: 'rechazada' }] };
const PAGO = { id: 'p1', courseId: 3, course: 'Fracciones', institution: 'Colegio Central', amount: 15000, currency: 'CRC', status: 'paid', testMode: true,
  paidByGuardian: false, receiptNumber: 'MEN-2026-000001', createdAt: '2026-12-03T14:00:00Z', paidAt: '2026-12-03T14:01:00Z', refundRequest: null };

beforeEach(() => { vi.clearAllMocks(); sesion.usuario = null; });
afterEach(cleanup);

describe('Pasarela de pruebas', () => {
  const abrir = () => render(<MemoryRouter initialEntries={['/pasarela-de-pruebas/sim_1']}><Routes><Route path="/pasarela-de-pruebas/:referencia" element={<PasarelaPruebas />} /></Routes></MemoryRouter>);

  it('avisa que no cobra y envía solo el número de tarjeta', async () => {
    api.get.mockResolvedValue({ data: SESION });
    api.post.mockResolvedValue({ data: { result: 'rechazada', reason: 'Fondos insuficientes (tarjeta de prueba).' } });
    abrir();
    expect(await screen.findByText('MODO DE PRUEBAS: no se cobra dinero')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Número de tarjeta'), { target: { value: '4000 0000 0000 0002' } });
    fireEvent.change(screen.getByLabelText('CVC'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Pagar/ }));
    expect(await screen.findByText(/Pago rechazado/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/test-gateway/sessions/sim_1/pay', { cardNumber: '4000 0000 0000 0002' });
  });

  it('una sesión pagada ya no muestra el formulario', async () => {
    api.get.mockResolvedValue({ data: { ...SESION, status: 'paid' } });
    abrir();
    expect(await screen.findByText(/Pago aprobado/)).toBeTruthy();
    expect(screen.queryByLabelText('Número de tarjeta')).toBeNull();
  });
});

describe('Mis pagos', () => {
  it('pide un reembolso con motivo', async () => {
    api.get.mockResolvedValue({ data: [PAGO] });
    api.post.mockResolvedValue({ data: { id: 1, status: 'pending' } });
    render(<MemoryRouter><AprendizPagos /></MemoryRouter>);
    expect((await screen.findByRole('link', { name: 'Ver recibo' })).getAttribute('href')).toBe('/aprendiz/pagos/p1/recibo');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir reembolso' }));
    fireEvent.change(screen.getByLabelText('¿Por qué pides el reembolso?'), { target: { value: 'El horario ya no me sirve.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(await screen.findByText(/Enviamos tu solicitud/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/payments/p1/refund-request', { reason: 'El horario ya no me sirve.' });
  });
});

describe('Ventas', () => {
  it('totales y decisión de un reembolso', async () => {
    api.get.mockResolvedValue({ data: { testMode: true, totals: { CRC: { paid: 15000, refunded: 0, paidCount: 1, refundedCount: 0 } },
      payments: [{ ...PAGO, buyer: 'Ana', refundRequest: { id: 9, status: 'pending', reason: 'No me sirve el horario.' } }] } });
    api.post.mockResolvedValue({ data: { id: 9, status: 'approved' } });
    render(<MemoryRouter><AdminVentas /></MemoryRouter>);
    expect(await screen.findByText(/Modo de pruebas/)).toBeTruthy();
    expect(screen.getByText(/neto/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar reembolso' }));
    expect(await screen.findByText(/Reembolso aprobado/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/refund-requests/9/decide', { decision: 'approve' });
  });
});
