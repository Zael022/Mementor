import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/services/api.js';
import Login from '../src/Pages/Login.jsx';

const estado = vi.hoisted(() => ({ fallo: null }));
vi.mock('../src/context/SesionContext.jsx', () => ({
  useSesion: () => ({ usuario: null, iniciarSesion: vi.fn(async () => { throw estado.fallo; }) }),
  rutaInicial: () => '/',
}));
vi.mock('../src/Componentes/AccesoRapido.jsx', () => ({ default: () => null }));

// Lienzo de prueba: jsdom no dibuja; se registra cuántos puntos se pintan.
let puntos = 0;
beforeEach(() => {
  puntos = 0;
  const particulas = { setTransform() {}, clearRect() {}, beginPath() {}, fill() {}, arc() { puntos += 1; }, globalAlpha: 1, fillStyle: '' };
  // Los demás lienzos de la portada se comportan como en jsdom: sin contexto.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function contexto() {
    return this.dataset.testid === 'particulas' ? particulas : null;
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((paso) => setTimeout(() => paso(performance.now()), 0));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => clearTimeout(id));
  document.documentElement.removeAttribute('data-movimiento');
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.removeAttribute('data-movimiento'); });

async function intentar(clave) {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'ana@ejemplo.test' } });
  const campo = screen.getByLabelText('Contraseña');
  fireEvent.change(campo, { target: { value: clave } });
  await act(async () => {
    fireEvent.submit(campo.closest('form'));
    await new Promise((listo) => setTimeout(listo, 20));
  });
  return campo;
}

describe('login con partículas (componente 06)', () => {
  it('con credenciales incorrectas borra la contraseña, deja escribir y hace caer sus puntos', async () => {
    estado.fallo = new ApiError(401, 'UNAUTHENTICATED', 'Correo o contraseña incorrectos.');
    const campo = await intentar('secreta1');
    expect(campo.value).toBe('');
    expect(document.activeElement).toBe(campo);
    expect(screen.getByText('Correo o contraseña incorrectos.')).toBeTruthy();
    // Una partícula por carácter (8), sin conservar los caracteres.
    expect(puntos % 8).toBe(0);
    expect(puntos).toBeGreaterThan(0);
    expect(screen.getByTestId('particulas').getAttribute('aria-hidden')).toBe('true');
    expect(JSON.stringify(localStorage)).not.toContain('secreta1');
  });

  it('un error de red o de servidor no borra la contraseña ni lanza partículas', async () => {
    estado.fallo = new ApiError(503, 'SERVICE_UNAVAILABLE', 'El servicio no está disponible.');
    const campo = await intentar('secreta1');
    expect(campo.value).toBe('secreta1');
    expect(puntos).toBe(0);
  });

  it('la cuenta bloqueada tampoco lanza partículas (no altera la protección antiabuso)', async () => {
    estado.fallo = new ApiError(429, 'RATE_LIMITED', 'Cuenta bloqueada temporalmente.');
    const campo = await intentar('secreta1');
    expect(campo.value).toBe('secreta1');
    expect(puntos).toBe(0);
  });

  it('con movimiento reducido solo borra la contraseña y muestra el mensaje', async () => {
    document.documentElement.setAttribute('data-movimiento', 'reducido');
    estado.fallo = new ApiError(401, 'UNAUTHENTICATED', 'Correo o contraseña incorrectos.');
    const campo = await intentar('secreta1');
    expect(campo.value).toBe('');
    expect(puntos).toBe(0);
  });
});
