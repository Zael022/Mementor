import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Cargando } from '../src/Componentes/Estados.jsx';

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('explica la espera solo cuando la carga tarda varios segundos', () => {
  vi.useFakeTimers();
  render(<Cargando forma="tarjetas" />);
  expect(screen.queryByText(/servidor está tardando/)).toBeNull();
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.getByText(/servidor está tardando/)).toBeTruthy();
});
