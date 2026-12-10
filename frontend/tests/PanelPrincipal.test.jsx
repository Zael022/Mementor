import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PanelPrincipal from '../src/Pages/PanelPrincipal.jsx';

const estado = vi.hoisted(() => ({ usuario: { id: 1, role: 'teacher', displayName: 'Ana Prueba' }, consultas: [], fallo: null }));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: estado.usuario }) }));
vi.mock('../src/hooks/useDatos.js', () => ({ useDatos: (ruta) => {
  estado.consultas.push(ruta);
  if (!ruta) return { datos: null, cargando: false, error: null };
  if (ruta === estado.fallo) return { datos: null, cargando: false, error: new Error('Sin conexión') };
  const datos = ruta.startsWith('/me/calendar') ? { items: [{ id: 1, type: 'session', title: 'Clase real', courseTitle: 'Curso A', at: '2026-01-01T12:00:00Z' }] }
    : ruta === '/me/todo' ? { toReview: [{ submissionId: 1, assignmentTitle: 'Entrega real', courseTitle: 'Curso A' }] }
      : ruta === '/me/home' ? { courses: [{ id: 1 }], assignments: [], sessions: [] }
        : ruta === '/catalog/recommendations' ? { results: [] }
          : ruta.startsWith('/audit-logs') ? [{ id: 1, action: 'evento.real', resourceType: 'curso' }]
            : ruta.startsWith('/institutions') ? [{ id: 1, name: 'Institución real' }]
              : ruta.startsWith('/users') ? [{ id: 1, displayName: 'Persona real', email: 'persona@example.test' }]
                : [{ id: 1, title: 'Curso real', code: 'CUR-1' }];
  return { datos, meta: { total: 7 }, cargando: false, error: null };
} }));

afterEach(() => { cleanup(); estado.consultas = []; estado.fallo = null; });
function mostrar(rol) { estado.usuario = { id: 1, role: rol, displayName: 'Ana Prueba' }; return render(<MemoryRouter><PanelPrincipal /></MemoryRouter>); }

describe('Panel principal por rol', () => {
  it('muestra cursos, entregas y clases del docente con datos existentes', () => {
    mostrar('teacher');
    expect(screen.getByText('Clase real')).toBeTruthy();
    expect(screen.getByText('Entrega real')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mis cursos/ }).getAttribute('href')).toBe('/docente/cursos');
    expect(estado.consultas).toContain('/me/todo');
    expect(estado.consultas.some((ruta) => ruta?.startsWith('/users'))).toBe(false);
  });

  it('limita las consultas y los accesos según el rol', () => {
    for (const [rol, esperado, noPermitido] of [
      ['student', '/me/home', '/users?limit=3'],
      ['learner', '/catalog/recommendations', '/me/todo'],
      ['institution_admin', '/users?limit=3', '/institutions?limit=3'],
      ['platform_admin', '/institutions?limit=3', '/users?limit=3'],
      ['auditor', '/audit-logs?limit=3', '/users?limit=3'],
    ]) {
      estado.consultas = [];
      const vista = mostrar(rol);
      expect(screen.getByText('PANEL PRINCIPAL')).toBeTruthy();
      expect(estado.consultas).toContain(esperado);
      expect(estado.consultas).not.toContain(noPermitido);
      vista.unmount();
    }
  });

  it('informa cuando faltan datos en vez de mostrarlos como cero', () => {
    estado.fallo = '/me/todo';
    mostrar('teacher');
    const tarjeta = screen.getByRole('link', { name: /Por revisar/ });
    expect(tarjeta.textContent).toContain('No disponible');
    expect(screen.getByText('No se pudo cargar esta información.')).toBeTruthy();
  });
});
