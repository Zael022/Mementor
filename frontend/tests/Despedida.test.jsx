import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Confirmaciones from '../src/Componentes/Confirmaciones.jsx';
import { mostrarDespedida } from '../src/services/confirmacion.js';

describe('Despedida al cerrar sesión', () => {
  it('muestra a Orbi saludando con el nombre, se anuncia y se resuelve sola', async () => {
    render(<Confirmaciones><p>App</p></Confirmaciones>);
    let terminada = false;
    act(() => { mostrarDespedida('Daisy').then(() => { terminada = true; }); });
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toContain('¡Hasta pronto, Daisy!');
    expect(aviso.textContent).toContain('Cerrando tu sesión');
    await act(() => new Promise((listo) => setTimeout(listo, 1600)));
    expect(terminada).toBe(true);
  });

  it('sin Confirmaciones montado no bloquea el cierre de sesión', async () => {
    await expect(mostrarDespedida('Ana')).resolves.toBeUndefined();
  });
});
