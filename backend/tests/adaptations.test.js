import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson } from './helpers.js';
import { setAiProviderForTests } from '../src/services/aiProvider.js';
import { fragmentos } from '../src/services/adaptationService.js';

// Parte J5b: versiones con IA solo a partir del material del docente, con citas verificadas y aprobación previa.
const ctx = {};
const LECCION = [
  'Una fracción representa partes iguales de un entero.',
  'El denominador indica en cuántas partes iguales se divide el entero y nunca puede ser cero.',
  'El numerador indica cuántas de esas partes se toman.',
].join('\n\n');
let salida;
let llamadas = 0;
const modelo = () => setAiProviderForTests({ complete: async () => { llamadas += 1; return { text: JSON.stringify(salida), model: 'modelo-de-prueba' }; } });

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.adaptaciones@prueba.test');
  const platform = await loginAs('operador.adaptaciones@prueba.test');
  ctx.a = await setupInstitution(platform, 'Adaptaciones A');
  ctx.b = await setupInstitution(platform, 'Adaptaciones B');
  ({ courseId: ctx.cursoId, topicId: ctx.temaId } = await setupCourse(ctx.a, 'ADAP-1'));
  ctx.leccionId = await publishLesson(ctx.a.teacher, ctx.temaId, 'Fracciones', LECCION);
  ctx.corta = await publishLesson(ctx.a.teacher, ctx.temaId, 'Corta', 'Hola a todos.');
});

afterEach(() => setAiProviderForTests(null));
after(closeDatabase);

test('la lección se divide en fragmentos citables', () => {
  assert.deepEqual(fragmentos(LECCION).map((fuente) => fuente.sourceId), ['S1', 'S2', 'S3']);
});

test('sin material suficiente no se llama al modelo', async () => {
  modelo();
  llamadas = 0;
  const respuesta = await ctx.a.teacher.post(`/lessons/${ctx.corta}/adaptations`, { kind: 'summary' });
  assert.equal(respuesta.body.error.code, 'NO_EVIDENCE');
  assert.equal(llamadas, 0);
});

test('genera un borrador con citas; quien cursa no lo ve hasta que el docente lo aprueba', async () => {
  modelo();
  salida = { content: 'El denominador indica en cuántas partes iguales se divide el entero [S2]. El numerador indica cuántas partes se toman [S3].', citedSourceIds: ['S2', 'S3'] };
  assert.equal((await ctx.a.student.post(`/lessons/${ctx.leccionId}/adaptations`, { kind: 'summary' })).status, 403);
  assert.equal((await ctx.b.teacher.post(`/lessons/${ctx.leccionId}/adaptations`, { kind: 'summary' })).status, 404);
  const generada = await ctx.a.teacher.post(`/lessons/${ctx.leccionId}/adaptations`, { kind: 'summary' });
  assert.equal(generada.status, 201, JSON.stringify(generada.body));
  assert.equal(generada.body.data.status, 'draft');
  assert.deepEqual(generada.body.data.citations.map((cita) => cita.paragraph), [2, 3]);
  ctx.resumen = generada.body.data.id;
  assert.deepEqual((await ctx.a.student.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations, []);
  const aprobada = await ctx.a.teacher.patch(`/adaptations/${ctx.resumen}`, { status: 'approved' });
  assert.equal(aprobada.body.data.status, 'approved');
  const vista = (await ctx.a.student.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations;
  assert.equal(vista.length, 1);
  assert.equal(vista[0].status, undefined, 'quien cursa no ve datos de gestión');
  assert.equal((await ctx.a.student.post(`/adaptations/${ctx.resumen}/view`)).status, 204);
  assert.equal((await ctx.a.teacher.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations[0].views, 1);
});

test('si la IA agrega algo que no está en la lección, no se guarda', async () => {
  modelo();
  salida = { content: 'El denominador de una fracción siempre es 12 y se usa en 1850 [S2].', citedSourceIds: ['S2'] };
  const respuesta = await ctx.a.teacher.post(`/lessons/${ctx.leccionId}/adaptations`, { kind: 'examples' });
  assert.equal(respuesta.body.error.code, 'AI_OUTPUT_BLOCKED');
  salida = { content: 'Texto sin ninguna marca de fuente para nada en absoluto.', citedSourceIds: [] };
  assert.equal((await ctx.a.teacher.post(`/lessons/${ctx.leccionId}/adaptations`, { kind: 'glossary' })).body.error.code, 'AI_OUTPUT_BLOCKED');
});

test('si la lección cambia, la versión se oculta hasta regenerarla', async () => {
  await ctx.a.teacher.patch(`/lessons/${ctx.leccionId}`, { bodyMd: `${LECCION}\n\nUna fracción propia tiene el numerador menor que el denominador.` });
  assert.equal((await ctx.a.student.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations.length, 0);
  const gestion = (await ctx.a.teacher.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations[0];
  assert.equal(gestion.stale, true);
  assert.equal((await ctx.a.teacher.patch(`/adaptations/${ctx.resumen}`, { status: 'approved' })).body.error.code, 'STALE');
  assert.equal((await ctx.a.teacher.patch(`/adaptations/${ctx.resumen}`, { status: 'hidden' })).status, 200);
  assert.equal((await ctx.a.teacher.delete(`/adaptations/${ctx.resumen}`)).status, 204);
});

test('el orden sigue las preferencias del diagnóstico', async () => {
  modelo();
  salida = { content: 'El numerador indica cuántas partes se toman [S3].', citedSourceIds: ['S3'] };
  for (const kind of ['summary', 'examples']) {
    const fila = (await ctx.a.teacher.post(`/lessons/${ctx.leccionId}/adaptations`, { kind })).body.data;
    await ctx.a.teacher.patch(`/adaptations/${fila.id}`, { status: 'approved' });
  }
  assert.deepEqual((await ctx.a.student.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations.map((item) => item.kind), ['summary', 'examples']);
  await ctx.a.teacher.put(`/courses/${ctx.cursoId}/diagnostic/config`, { enabled: true });
  await ctx.a.student.post(`/courses/${ctx.cursoId}/diagnostic`, { formats: ['examples'] });
  assert.deepEqual((await ctx.a.student.get(`/lessons/${ctx.leccionId}/adaptations`)).body.data.adaptations.map((item) => item.kind), ['examples', 'summary']);
});
