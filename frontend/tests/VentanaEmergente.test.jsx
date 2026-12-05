import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import VentanaEmergente from '../src/Componentes/VentanaEmergente.jsx';

// jsdom no implementa showModal: basta con marcar el diálogo como abierto.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
});
afterEach(cleanup);

describe('VentanaEmergente', () => {
  it('se nombra con su título y se cierra con «Cerrar» o Escape', () => {
    const alCerrar = vi.fn();
    render(<VentanaEmergente titulo="Nueva lección" subtitulo="Tema: Fracciones" alCerrar={alCerrar}><p>Contenido</p></VentanaEmergente>);
    const ventana = screen.getByRole('dialog', { name: 'Nueva lección' });
    expect(screen.getByText('Tema: Fracciones')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent(ventana, new Event('cancel', { cancelable: true }));
    expect(alCerrar).toHaveBeenCalledTimes(2);
  });

  it('tocar el fondo solo cierra si se pide (los formularios no se pierden por un clic)', () => {
    const alCerrar = vi.fn();
    const { rerender } = render(<VentanaEmergente titulo="Formulario" alCerrar={alCerrar}><p>Texto</p></VentanaEmergente>);
    fireEvent.click(screen.getByRole('dialog'));
    expect(alCerrar).not.toHaveBeenCalled();
    rerender(<VentanaEmergente titulo="Día" alCerrar={alCerrar} cerrarAlTocarFuera><p>Texto</p></VentanaEmergente>);
    fireEvent.click(screen.getByRole('dialog'));
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });
});
