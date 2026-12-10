import { cleanup, render, screen } from '@testing-library/react';
import { LazyMotion, domMax } from 'motion/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import HerramientasTelefono from '../src/Componentes/HerramientasTelefono.jsx';

const catalogo = [
  { key: 'tutor', name: 'Tutor del curso' },
  { key: 'question_generator', name: 'Generador de preguntas' },
  { key: 'study_coach', name: 'Plan de estudio' },
];

const montar = (props) => render(
  <MemoryRouter><LazyMotion features={domMax}><HerramientasTelefono catalogo={catalogo} {...props} /></LazyMotion></MemoryRouter>,
);

describe('Herramientas de IA en teléfono', () => {
  afterEach(cleanup);

  it('muestra solo las herramientas con página y marca la activa', () => {
    montar({ activa: 'study_coach' });
    const nav = screen.getByRole('navigation', { name: 'Herramientas de IA' });
    const enlaces = nav.querySelectorAll('a');
    expect(enlaces).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Plan de estudio' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Generador de preguntas' }).getAttribute('href')).toBe('/asistentes/question_generator');
    expect(document.querySelector('.herramientas-titulo').textContent).toBe('Plan de estudio');
  });

  it('sin herramienta activa pide elegir una, y sin herramientas no se dibuja', () => {
    const { unmount } = montar();
    expect(document.querySelector('.herramientas-titulo').textContent).toBe('Elige uno');
    unmount();
    render(<MemoryRouter><HerramientasTelefono catalogo={[{ key: 'tutor', name: 'Tutor' }]} /></MemoryRouter>);
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
