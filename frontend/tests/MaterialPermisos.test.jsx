import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccionesMaterial } from '../src/Componentes/MaterialPermisos.jsx';

// Fase 3: la interfaz muestra solo lo que el rol permite; el servidor sigue siendo quien decide.
const estado = vi.hoisted(() => ({ respuestas: {}, llamadas: [] }));
vi.mock('../src/services/api.js', () => {
  const registrar = (metodo) => vi.fn((ruta, cuerpo) => { estado.llamadas.push([metodo, ruta, cuerpo]); return Promise.resolve({ data: {} }); });
  return {
    api: {
      get: vi.fn((ruta) => { estado.llamadas.push(['get', ruta]); return Promise.resolve({ data: estado.respuestas[ruta] }); }),
      post: registrar('post'), put: registrar('put'), patch: registrar('patch'), delete: registrar('delete'),
    },
  };
});

const base = { id: 4, title: 'Guía', commentCount: 1 };
const comentarios = (extra = {}) => ({
  myRole: 'commenter', commentPolicy: 'course', canComment: true, canModerate: false,
  comments: [{ id: 1, parentId: null, body: 'Primera duda', hidden: false, author: { id: 2, displayName: 'Ana' }, canDelete: false, canHide: false, createdAt: '2026-12-01T10:00:00Z' }],
  ...extra,
});

beforeEach(() => {
  estado.respuestas = {};
  estado.llamadas = [];
  // jsdom no abre el diálogo nativo: se simula lo mínimo.
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
});
afterEach(cleanup);

describe('Permisos y comentarios por material', () => {
  it('el lector ve y lee comentarios, pero no puede escribir ni administrar', async () => {
    estado.respuestas['/materials/4/comments'] = comentarios({ myRole: 'viewer', canComment: false });
    render(<AccionesMaterial material={{ ...base, myRole: 'viewer', canModerate: false }} />);
    expect(screen.queryByRole('button', { name: /Permisos/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Comentarios \(1\)/ }));
    expect(await screen.findByText('Primera duda')).toBeTruthy();
    expect(screen.getByText(/no comentarlo/)).toBeTruthy();
    expect(screen.queryByLabelText('Tu comentario')).toBeNull();
  });

  it('el comentarista publica un comentario', async () => {
    estado.respuestas['/materials/4/comments'] = comentarios();
    render(<AccionesMaterial material={{ ...base, myRole: 'commenter', canModerate: false }} />);
    fireEvent.click(screen.getByRole('button', { name: /Comentarios/ }));
    fireEvent.change(await screen.findByLabelText('Tu comentario'), { target: { value: '¿Hay ejemplos?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(estado.llamadas).toContainEqual(['post', '/materials/4/comments', { body: '¿Hay ejemplos?', parentId: null }]));
  });

  it('el editor ve los permisos sin poder cambiarlos (sin delegación)', async () => {
    estado.respuestas['/materials/4/permissions'] = { canManage: false, commentPolicy: 'course', owner: { displayName: 'Profe' }, permissions: [{ userId: 9, displayName: 'Luis', personRole: 'student', role: 'viewer' }] };
    render(<AccionesMaterial material={{ ...base, myRole: 'editor', canModerate: true }} />);
    fireEvent.click(screen.getByRole('button', { name: /Permisos/ }));
    expect(await screen.findByText(/solo el dueño los cambia/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Comentarios cerrados' }).matches(':disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: /Quitar/ })).toBeNull();
    expect(estado.llamadas.some(([, ruta]) => ruta === '/materials/4/members')).toBe(false);
  });

  it('el dueño da un permiso; a un estudiante no se le ofrece «Editor»', async () => {
    estado.respuestas['/materials/4/permissions'] = { canManage: true, commentPolicy: 'course', owner: { displayName: 'Profe' }, permissions: [] };
    estado.respuestas['/materials/4/members'] = [{ id: 11, displayName: 'Bea', role: 'student' }, { id: 12, displayName: 'Carlos', role: 'teacher' }];
    render(<AccionesMaterial material={{ ...base, myRole: 'owner', canModerate: true }} />);
    fireEvent.click(screen.getByRole('button', { name: /Permisos/ }));
    const persona = await screen.findByLabelText('Persona del curso');
    await waitFor(() => expect(within(persona).getAllByRole('option')).toHaveLength(3));
    fireEvent.change(persona, { target: { value: '11' } });
    const rol = screen.getByLabelText('Rol en este material');
    expect(within(rol).queryByRole('option', { name: /^Editor/ })).toBeNull();
    fireEvent.change(rol, { target: { value: 'commenter' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar permiso' }));
    await waitFor(() => expect(estado.llamadas).toContainEqual(['put', '/materials/4/permissions/11', { role: 'commenter' }]));
    fireEvent.click(screen.getByRole('radio', { name: 'Comentarios cerrados' }));
    await waitFor(() => expect(estado.llamadas).toContainEqual(['patch', '/materials/4', { commentPolicy: 'closed' }]));
  });
});
