import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditorEvaluacion from '../src/Componentes/EditorEvaluacion.jsx';
import RubricaTarea, { RubricaEstudiante } from '../src/Componentes/RubricaTarea.jsx';
import AprendizProyecto from '../src/Pages/AprendizProyecto.jsx';
import PlanClase from '../src/Pages/PlanClase.jsx';

// Fase 5b: revisión obligatoria del examen con IA, plan de clase, rúbrica y proyecto con la API simulada.
const { estado, responder } = vi.hoisted(() => {
  const estado = { respuestas: {}, llamadas: [], rol: 'teacher' };
  const responder = (metodo) => (ruta, cuerpo) => {
    estado.llamadas.push({ metodo, ruta, cuerpo });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`];
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta ?? { data: [] });
  };
  return { estado, responder };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { id: 1, role: estado.rol }, preferencias: {} }) }));
vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn(() => Promise.resolve(true)) }));

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; estado.rol = 'teacher'; });
afterEach(cleanup);
const ultima = (metodo) => estado.llamadas.filter((llamada) => llamada.metodo === metodo).at(-1);
const conRuta = (ruta, patron, elemento) => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path={patron} element={elemento} /><Route path="*" element={<p>Otra página</p>} /></Routes></MemoryRouter>);

const EXAMEN = {
  id: 4, title: 'Examen de fracciones', status: 'draft', aiGenerated: true, aiReviewedAt: null,
  questions: [{ id: 11, stem: '¿Cuánto es 1/2 + 1/2?', points: 1, explanation: 'Se suman numeradores.', citations: [{ title: 'Lección: Fracciones' }],
    options: [{ id: 1, body: '1', isCorrect: true }, { id: 2, body: '2', isCorrect: false }] }],
};

describe('Examen propuesto por IA', () => {
  it('no deja publicar hasta confirmar la revisión y muestra la fuente de cada pregunta', async () => {
    estado.respuestas['GET /assessments/4'] = { data: EXAMEN };
    render(<EditorEvaluacion evaluacionId={4} alCambiar={vi.fn()} />);
    expect(await screen.findByText(/Fuente del curso: Lección: Fracciones/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publicar evaluación' }).disabled).toBe(true);
    const confirmar = screen.getByRole('button', { name: 'Confirmar revisión' });
    expect(confirmar.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Revisé cada pregunta/ }));
    estado.respuestas['GET /assessments/4'] = { data: { ...EXAMEN, aiReviewedAt: '2026-12-10T10:00:00Z' } };
    await act(async () => { fireEvent.click(confirmar); });
    expect(ultima('POST').ruta).toBe('/assessments/4/ai-review');
    expect(await screen.findByText(/revisión confirmada/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publicar evaluación' }).disabled).toBe(false);
  });
});

const PLAN = {
  id: 9, courseId: 3, title: 'Fracciones equivalentes', minutes: 45, topicId: 5, aiGenerated: true, lessonId: null,
  plan: { objectives: ['Reconocer fracciones equivalentes'], check: 'Ticket de salida', differentiation: null,
    sequence: [{ phase: 'inicio', minutes: 10, activity: 'Pregunta disparadora' }, { phase: 'desarrollo', minutes: 35, activity: 'Trabajo en parejas' }],
    resources: [{ type: 'lesson', id: 2, title: 'Fracciones' }] },
};

describe('Plan de clase', () => {
  it('bloquea guardar si los tiempos no suman la duración y crea la lección en borrador', async () => {
    estado.respuestas['GET /lesson-plans/9'] = { data: PLAN };
    estado.respuestas['GET /courses/3'] = { data: { id: 3, modules: [{ topics: [{ id: 5, title: 'Fracciones' }] }] } };
    estado.respuestas['POST /lesson-plans/9/lesson'] = { data: { lessonId: 77 } };
    conRuta('/docente/planes/9', '/docente/planes/:id', <PlanClase />);
    expect(await screen.findByText('Los tiempos suman 45 de 45 minutos.')).toBeTruthy();
    expect(screen.getByText('Lección: Fracciones')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Minutos del momento 2'), { target: { value: '30' } });
    expect(screen.getByText(/suman 40 de 45 minutos\. Ajústalos/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar plan' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Minutos del momento 2'), { target: { value: '35' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar plan' })); });
    expect(ultima('PATCH').cuerpo.plan.sequence.map((paso) => paso.minutes)).toEqual([10, 35]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Crear lección en borrador' })); });
    expect(ultima('POST').cuerpo).toEqual({ topicId: 5 });
    expect(await screen.findByText('Otra página')).toBeTruthy();
  });
});

const RUBRICA = { criteria: [
  { name: 'Claridad', description: '', levels: [{ label: 'Logrado', points: 6, descriptor: 'Se entiende' }, { label: 'En proceso', points: 2, descriptor: '' }] },
  { name: 'Ejemplos', description: '', levels: [{ label: 'Logrado', points: 4, descriptor: '' }, { label: 'En proceso', points: 1, descriptor: '' }] },
] };

describe('Rúbrica de una tarea', () => {
  it('propone con IA, exige que sume el puntaje de la tarea y guarda como borrador', async () => {
    estado.respuestas['GET /assignments/6/rubric'] = { data: { rubric: null } };
    estado.respuestas['POST /assignments/6/rubric/propose'] = { data: RUBRICA };
    render(<RubricaTarea tarea={{ id: 6, maxPoints: 10 }} />);
    const proponer = await screen.findByRole('button', { name: 'Proponer rúbrica con IA' });
    await act(async () => { fireEvent.click(proponer); });
    expect(screen.getByText('Propuesto por IA')).toBeTruthy();
    expect(screen.getByText('Suma de los máximos: 10 de 10 puntos.')).toBeTruthy();
    fireEvent.change(screen.getAllByLabelText('Puntos del nivel 1')[0], { target: { value: '7' } });
    expect(screen.getByRole('button', { name: 'Guardar rúbrica' }).disabled).toBe(true);
    fireEvent.change(screen.getAllByLabelText('Puntos del nivel 1')[0], { target: { value: '6' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar rúbrica' })); });
    expect(ultima('PUT').ruta).toBe('/assignments/6/rubric');
    expect(ultima('PUT').cuerpo.aiGenerated).toBe(true);
    expect(ultima('PUT').cuerpo.criteria[0].levels[0].points).toBe(6);
  });

  it('a quien cursa solo le muestra la rúbrica si la API la devuelve aprobada', async () => {
    estado.respuestas['GET /assignments/6/rubric'] = { data: { rubric: { ...RUBRICA, maxPoints: 10, status: 'approved' } } };
    render(<RubricaEstudiante tareaId={6} />);
    expect(await screen.findByRole('table', { name: 'Rúbrica · 10 puntos' })).toBeTruthy();
    cleanup();
    estado.respuestas['GET /assignments/6/rubric'] = { data: { rubric: null } };
    const { container } = render(<RubricaEstudiante tareaId={6} />);
    await act(async () => {});
    expect(container.textContent).toBe('');
  });
});

const PROYECTO = {
  id: 12, title: 'Bitácora de gastos', topic: 'Hojas de cálculo', brief: 'Registra tus gastos de un mes.', deliverable: 'Una hoja con gráficos',
  status: 'active', aiGenerated: true, routeId: null,
  milestones: [{ title: 'Diseñar columnas', detail: null, done: true }, { title: 'Cargar datos', detail: 'Al menos 20 filas', done: false }],
  progress: { done: 1, total: 2, percent: 50 },
};

describe('Proyecto del aprendiz', () => {
  it('marca hitos, lo suma a una ruta activa y lo edita', async () => {
    estado.rol = 'learner';
    estado.respuestas['GET /me/projects/12'] = { data: PROYECTO };
    estado.respuestas['GET /me/learning/routes'] = { data: [{ id: 3, title: 'Excel desde cero', status: 'active' }, { id: 4, title: 'Vieja', status: 'archived' }] };
    conRuta('/aprendiz/proyectos/12', '/aprendiz/proyectos/:id', <AprendizProyecto />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Bitácora de gastos' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Avance del proyecto' }).getAttribute('aria-valuenow')).toBe('50');
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: /Cargar datos/ })); });
    expect(ultima('PUT')).toMatchObject({ ruta: '/me/projects/12/milestones/1', cuerpo: { done: true } });

    const selector = screen.getByLabelText('Sumar a una ruta');
    expect([...selector.options].map((opcion) => opcion.text)).toEqual(['Elige una ruta', 'Excel desde cero']);
    fireEvent.change(selector, { target: { value: '3' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sumar a la ruta' })); });
    expect(ultima('POST')).toMatchObject({ ruta: '/me/projects/12/route', cuerpo: { routeId: 3 } });

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar hito 1' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar' })); });
    expect(ultima('PATCH').cuerpo.milestones).toEqual([{ title: 'Cargar datos', detail: 'Al menos 20 filas', done: false }]);
  });
});
