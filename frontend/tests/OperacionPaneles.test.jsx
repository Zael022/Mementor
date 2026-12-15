import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminImportar from '../src/Pages/AdminImportar.jsx';
import AnaliticaInstitucional from '../src/Pages/AnaliticaInstitucional.jsx';
import Hallazgos from '../src/Pages/Hallazgos.jsx';
import PlataformaBanderas from '../src/Pages/PlataformaBanderas.jsx';
import Soporte from '../src/Pages/Soporte.jsx';

// Fase 4a: pantallas de operación con la API simulada; cada prueba define sus respuestas.
const { estado, responder } = vi.hoisted(() => {
  const estado = { rol: 'student', respuestas: {}, llamadas: [] };
  const responder = (metodo) => (ruta, cuerpo) => {
    estado.llamadas.push({ metodo, ruta, cuerpo });
    const respuesta = estado.respuestas[`${metodo} ${ruta}`] ?? estado.respuestas[`${metodo} *`];
    if (respuesta instanceof Error) return Promise.reject(respuesta);
    return Promise.resolve(typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta ?? { data: [] });
  };
  return { estado, responder };
});
vi.mock('../src/services/api.js', () => ({
  api: { get: responder('GET'), post: responder('POST'), put: responder('PUT'), patch: responder('PATCH'), delete: responder('DELETE') },
}));
vi.mock('../src/context/SesionContext.jsx', () => ({ useSesion: () => ({ usuario: { id: 1, role: estado.rol } }) }));
vi.mock('../src/services/confirmacion.js', () => ({ celebrarGuardado: vi.fn(), confirmarAccion: vi.fn(() => Promise.resolve(true)) }));

beforeEach(() => { estado.respuestas = {}; estado.llamadas = []; });
afterEach(cleanup);
const llamada = (metodo, ruta) => estado.llamadas.find((l) => l.metodo === metodo && l.ruta === ruta);
const conRutas = (ruta, elemento, patron = ruta) => render(<MemoryRouter initialEntries={[ruta]}><Routes><Route path={patron} element={elemento} /><Route path="/soporte/:id" element={<Soporte />} /></Routes></MemoryRouter>);

const TICKET = {
  id: 7, subject: 'No puedo entrar', category: 'access', priority: 'normal', status: 'open', escalated: false,
  requester: { id: 3, displayName: 'Ana' }, assignee: null, institution: { id: 1, name: 'Colegio' }, canHandle: false, mine: true,
  createdAt: '2026-12-09T10:00:00Z', updatedAt: '2026-12-09T10:00:00Z',
  messages: [{ id: 1, body: 'Me sale un error', internal: false, author: { id: 3, displayName: 'Ana' }, createdAt: '2026-12-09T10:00:00Z' }],
};

describe('Soporte', () => {
  it('quien pide ayuda ve sus solicitudes y abre una nueva', async () => {
    estado.rol = 'student';
    estado.respuestas['GET *'] = { data: [TICKET], meta: { page: 1, totalPages: 1 } };
    estado.respuestas['POST /support/tickets'] = { data: { id: 7, status: 'open' } };
    estado.respuestas['GET /support/tickets/7'] = { data: TICKET };
    conRutas('/soporte', <Soporte />);
    expect(await screen.findByText('No puedo entrar')).toBeTruthy();
    expect(estado.llamadas[0].ruta).toBe('/support/tickets?view=mine&page=1&limit=20');
    expect(screen.queryByLabelText('Ver')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nueva solicitud' }));
    fireEvent.change(screen.getByLabelText('Asunto'), { target: { value: 'Otra duda' } });
    fireEvent.change(screen.getByLabelText('Describe lo que pasa'), { target: { value: 'No veo mis notas del curso.' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Enviar solicitud' }).closest('form'));
    await screen.findByRole('heading', { name: 'No puedo entrar' });
    expect(llamada('POST', '/support/tickets').cuerpo).toEqual({ subject: 'Otra duda', body: 'No veo mis notas del curso.', category: 'technical', priority: 'normal' });
    // Quien pide ayuda no ve la gestión ni puede escribir notas internas.
    expect(screen.queryByRole('heading', { name: 'Gestión' })).toBeNull();
    expect(screen.queryByLabelText(/Nota interna/)).toBeNull();
  });

  it('quien atiende ve la bandeja, gestiona y deja notas internas', async () => {
    estado.rol = 'institution_admin';
    const atendible = { ...TICKET, canHandle: true, mine: false, messages: [...TICKET.messages, { id: 2, body: 'Revisar acceso', internal: true, author: { id: 1, displayName: 'Dirección' }, createdAt: '2026-12-09T11:00:00Z' }] };
    estado.respuestas['GET /support/tickets/7'] = { data: atendible };
    estado.respuestas['GET /support/tickets/7/assignees'] = { data: [{ id: 1, displayName: 'Dirección' }] };
    estado.respuestas['PATCH /support/tickets/7'] = { data: {} };
    estado.respuestas['POST /support/tickets/7/messages'] = { data: {} };
    conRutas('/soporte/7', <Soporte />, '/soporte/:id');
    expect(await screen.findByRole('heading', { name: 'Gestión' })).toBeTruthy();
    expect(screen.getAllByText('Nota interna').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'in_progress' } });
    await waitFor(() => expect(llamada('PATCH', '/support/tickets/7')?.cuerpo).toEqual({ status: 'in_progress' }));
    fireEvent.click(screen.getByRole('button', { name: 'Escalar a la plataforma' }));
    await waitFor(() => expect(estado.llamadas.filter((l) => l.metodo === 'PATCH').at(-1).cuerpo).toEqual({ escalated: true }));
    fireEvent.click(screen.getByLabelText(/Nota interna \(no la ve/));
    fireEvent.change(screen.getByLabelText('Nota interna'), { target: { value: 'Llamar mañana' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Guardar nota' }).closest('form'));
    await waitFor(() => expect(llamada('POST', '/support/tickets/7/messages')?.cuerpo).toEqual({ body: 'Llamar mañana', internal: true }));
  });
});

describe('Flags de funciones', () => {
  it('cambia el valor general y añade una excepción por institución', async () => {
    estado.respuestas['GET /platform/flags'] = { data: [{ id: 1, key: 'pomodoro', description: 'Temporizador', enabled: false, institutionId: null, overrides: [] }] };
    estado.respuestas['GET /institutions?limit=100'] = { data: [{ id: 4, name: 'Colegio Norte' }] };
    estado.respuestas['PUT *'] = { data: {} };
    render(<PlataformaBanderas />);
    const interruptor = await screen.findByRole('switch');
    fireEvent.click(interruptor);
    await waitFor(() => expect(llamada('PUT', '/platform/flags/pomodoro')?.cuerpo).toEqual({ enabled: true }));
    await screen.findByRole('option', { name: 'Colegio Norte' });
    fireEvent.change(screen.getByLabelText('Institución'), { target: { value: '4' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Añadir excepción' }).closest('form'));
    await waitFor(() => expect(estado.llamadas.filter((l) => l.metodo === 'PUT').at(-1).cuerpo).toEqual({ enabled: true, institutionId: 4 }));
  });
});

describe('Hallazgos', () => {
  const HALLAZGO = { id: 3, title: 'Accesos de madrugada', description: 'Hubo accesos fuera de horario.', severity: 'high', status: 'open', scopeType: 'course', scopeRef: 'MAT-1', evidence: [{ auditLogId: 12, note: 'inicio de sesión' }], response: null, auditor: { id: 9, displayName: 'Auditora' }, createdAt: '2026-12-09T10:00:00Z' };

  it('la auditoría registra un hallazgo con evidencia enlazada a la bitácora', async () => {
    estado.rol = 'auditor';
    estado.respuestas['GET /audit/findings'] = { data: [HALLAZGO] };
    estado.respuestas['POST /audit/findings'] = { data: HALLAZGO };
    render(<Hallazgos />);
    expect(await screen.findByText('Bitácora #12')).toBeTruthy();
    expect(screen.queryByLabelText('Respuesta de la dirección')).toBeNull();
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Permisos amplios' } });
    fireEvent.change(screen.getByLabelText('Qué se encontró'), { target: { value: 'Un material tiene demasiados editores.' } });
    fireEvent.change(screen.getByLabelText('Alcance'), { target: { value: 'course' } });
    fireEvent.change(screen.getByLabelText('Referencia'), { target: { value: 'MAT-1' } });
    fireEvent.change(screen.getByLabelText('Evidencia (opcional)'), { target: { value: '#40 permiso otorgado\nrevisión manual' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Registrar hallazgo' }).closest('form'));
    await waitFor(() => expect(llamada('POST', '/audit/findings')?.cuerpo).toEqual({
      title: 'Permisos amplios', description: 'Un material tiene demasiados editores.', severity: 'medium', scopeType: 'course', scopeRef: 'MAT-1',
      evidence: [{ auditLogId: 40, note: 'permiso otorgado' }, { note: 'revisión manual' }],
    }));
  });

  it('la dirección responde y cambia el estado', async () => {
    estado.rol = 'institution_admin';
    estado.respuestas['GET /audit/findings'] = { data: [HALLAZGO] };
    estado.respuestas['PATCH /audit/findings/3'] = { data: {} };
    render(<Hallazgos />);
    await screen.findByText('Accesos de madrugada');
    expect(screen.queryByRole('heading', { name: 'Nuevo hallazgo' })).toBeNull();
    const tarjeta = screen.getByText('Accesos de madrugada').closest('li');
    fireEvent.change(within(tarjeta).getByLabelText('Respuesta de la dirección'), { target: { value: 'Se ajustó el horario.' } });
    fireEvent.change(within(tarjeta).getByLabelText('Estado'), { target: { value: 'resolved' } });
    fireEvent.submit(within(tarjeta).getByRole('button', { name: 'Guardar respuesta' }).closest('form'));
    await waitFor(() => expect(llamada('PATCH', '/audit/findings/3')?.cuerpo).toEqual({ status: 'resolved', response: 'Se ajustó el horario.' }));
  });
});

describe('Importación de personas', () => {
  it('revisa sin guardar, bloquea si hay errores y luego importa', async () => {
    const filas = (errores) => ({ data: { total: 2, valid: errores ? 1 : 2, invalid: errores ? 1 : 0, created: [], rows: [
      { line: 2, email: 'ana@x.edu', name: 'Ana', role: 'student', group: null, errors: [] },
      { line: 3, email: 'luis@x.edu', name: 'Luis', role: 'teacher', group: null, errors: errores ? ['Correo repetido en el archivo.'] : [] },
    ] } });
    let conErrores = true;
    estado.respuestas['POST /institution/users/import'] = (cuerpo) => (cuerpo.confirm
      ? { data: { total: 2, valid: 2, invalid: 0, rows: [], created: [{ id: 1, email: 'ana@x.edu', displayName: 'Ana', invitationToken: 'tok1', invitationExpiresAt: '2026-12-16T00:00:00Z' }, { id: 2, email: 'luis@x.edu', displayName: 'Luis', invitationToken: 'tok2', invitationExpiresAt: '2026-12-16T00:00:00Z' }] } }
      : filas(conErrores));
    render(<MemoryRouter><AdminImportar /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Contenido del CSV'), { target: { value: 'correo,nombre,rol\nana@x.edu,Ana,estudiante\nluis@x.edu,Luis,docente' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Revisar' }).closest('form'));
    expect(await screen.findByText('Correo repetido en el archivo.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Importar/ })).toBeNull();
    expect(llamada('POST', '/institution/users/import').cuerpo.confirm).toBeUndefined();

    conErrores = false;
    fireEvent.submit(screen.getByRole('button', { name: 'Revisar' }).closest('form'));
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 personas' }));
    expect(await screen.findByRole('heading', { name: '2 cuentas creadas' })).toBeTruthy();
    expect(screen.getByLabelText('Enlaces de activación').value).toContain('/activar?token=tok2');
  });
});

describe('Analítica académica', () => {
  it('oculta las cifras de cursos con grupos pequeños y filtra por grupo', async () => {
    estado.respuestas['GET /institution/groups'] = { data: [{ id: 5, name: 'Primero A', members: 4 }] };
    estado.respuestas['GET *'] = { data: { minimumGroupSize: 3, summary: { courses: 2, completionPct: 60, averageScore: 80, attendanceRate: 90 }, courses: [
      { course: { id: 1, code: 'MAT', title: 'Matemática' }, students: 5, suppressed: false, completionPct: 60, averageScore: 80, attendanceRate: 90 },
      { course: { id: 2, code: 'ART', title: 'Arte' }, students: 2, suppressed: true, completionPct: null, averageScore: null, attendanceRate: null },
    ] } };
    render(<AnaliticaInstitucional />);
    expect(await screen.findByText('Oculto: grupo demasiado pequeño')).toBeTruthy();
    expect(screen.getAllByText('80 %').length).toBeGreaterThan(0);
    await screen.findByRole('option', { name: 'Primero A' });
    fireEvent.change(screen.getByLabelText('Grupo'), { target: { value: '5' } });
    await waitFor(() => expect(estado.llamadas.at(-1).ruta).toBe('/institution/academic-analytics?groupId=5'));
    expect(screen.getByRole('link', { name: 'Descargar CSV' }).getAttribute('href')).toBe('/api/v1/reports/academic.csv?groupId=5');
  });
});
