import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CambiarPerfil from '../src/Componentes/CambiarPerfil.jsx';

const cambiarPerfil = vi.fn();
let usuario;
vi.mock('../src/context/SesionContext.jsx', () => ({
  useSesion: () => ({ usuario, cambiarPerfil }),
  rutaInicial: (rol) => `/inicio-${rol}`,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const ROLES = [{ role: 'teacher', label: 'Docente' }, { role: 'student', label: 'Estudiante' }];

describe('CambiarPerfil', () => {
  it('no aparece en cuentas normales', () => {
    usuario = { role: 'teacher' };
    render(<MemoryRouter><CambiarPerfil /></MemoryRouter>);
    expect(screen.queryByLabelText('Ver como')).toBeNull();
  });

  it('cambia de perfil y lleva a la página de inicio del nuevo rol', async () => {
    usuario = { role: 'teacher', reviewRoles: ROLES };
    cambiarPerfil.mockResolvedValue({ role: 'student' });
    render(
      <MemoryRouter initialEntries={['/docente']}>
        <Routes>
          <Route path="/docente" element={<CambiarPerfil />} />
          <Route path="/inicio-student" element={<p>Inicio estudiante</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const menu = screen.getByLabelText('Ver como');
    expect(menu.value).toBe('teacher');
    fireEvent.change(menu, { target: { value: 'student' } });
    expect(cambiarPerfil).toHaveBeenCalledWith('student');
    await waitFor(() => expect(screen.getByText('Inicio estudiante')).toBeTruthy());
  });
});
