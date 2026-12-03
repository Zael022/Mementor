import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeerEnVozAlta from '../src/Componentes/LeerEnVozAlta.jsx';
import { GestionVersiones, VersionesAlumno } from '../src/Componentes/VersionesLeccion.jsx';
import { api } from '../src/services/api.js';

vi.mock('../src/services/api.js', async (importOriginal) => ({ ...await importOriginal(), api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const VERSION = { id: 4, kind: 'summary', content: 'El denominador indica las partes iguales [S2].', citations: [{ marker: 'S2', paragraph: 2, excerpt: 'El denominador indica en cuántas partes' }] };

beforeEach(() => { vi.clearAllMocks(); api.post.mockResolvedValue({}); });
afterEach(cleanup);

describe('Versiones de la lección', () => {
  it('quien cursa ve la versión con su etiqueta y la cita al párrafo', async () => {
    api.get.mockResolvedValue({ data: { adaptations: [VERSION], kinds: [] } });
    render(<MemoryRouter><VersionesAlumno leccionId={9} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Resumen' }));
    expect(screen.getByText('Generado con IA a partir del material del docente')).toBeTruthy();
    expect(screen.getByText(/las partes iguales \(párrafo 2\)/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/adaptations/4/view');
  });

  it('sin versiones aprobadas no muestra nada', async () => {
    api.get.mockResolvedValue({ data: { adaptations: [], kinds: [] } });
    const { container } = render(<MemoryRouter><VersionesAlumno leccionId={9} /></MemoryRouter>);
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(container.textContent).toBe('');
  });

  it('el docente genera y aprueba; una versión desactualizada no se aprueba', async () => {
    api.get.mockResolvedValue({ data: { kinds: ['summary', 'examples'], adaptations: [{ ...VERSION, status: 'draft', stale: false, views: 0 }, { ...VERSION, id: 5, kind: 'examples', status: 'draft', stale: true, views: 0 }] } });
    api.patch.mockResolvedValue({ data: {} });
    render(<MemoryRouter><GestionVersiones leccionId={9} /></MemoryRouter>);
    expect(await screen.findByText(/La lección cambió/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Aprobar' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText(/Versión aprobada/)).toBeTruthy();
    expect(api.patch).toHaveBeenCalledWith('/adaptations/4', { status: 'approved' });
  });
});

describe('Escuchar la lección', () => {
  it('usa la voz del navegador y se puede detener', () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    window.speechSynthesis = { speak, cancel };
    window.SpeechSynthesisUtterance = function Voz(texto) { this.text = texto; };
    render(<LeerEnVozAlta texto={'# Fracciones\n\nUna **fracción** tiene partes.'} titulo="Fracciones" />);
    fireEvent.click(screen.getByRole('button', { name: 'Escuchar la lección' }));
    expect(speak.mock.calls[0][0].text).toBe('Fracciones. Fracciones Una fracción tiene partes.');
    fireEvent.click(screen.getByRole('button', { name: 'Detener la lectura' }));
    expect(cancel).toHaveBeenCalled();
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });
});
