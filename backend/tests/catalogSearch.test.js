import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, app, request, PASSWORD } from './helpers.js';
import { CatalogAiSearch, CatalogSearchMiss, User } from '../src/models/index.js';
import { setAiProviderForTests } from '../src/services/aiProvider.js';
import { explicacionValida, normalizar } from '../src/services/catalogSearchService.js';
import { hashPassword } from '../src/utils/security.js';

// Parte J4: búsqueda híbrida. La IA entiende la consulta y explica; los resultados salen siempre de la base.
const ctx = {};
const buscar = (sesion, consulta) => (sesion ? sesion.get(`/catalog/search?${consulta}`) : request(app).get(`/api/v1/catalog/search?${consulta}`));
const BASE = { modality: 'virtual', language: 'es', selfPaced: true, currency: 'CRC', refundPolicy: 'Reembolso completo en 7 días.' };

async function publicar(codigo, titulo, ficha) {
  const curso = await ctx.a.teacher.post('/courses', { code: codigo, title: titulo });
  const id = curso.body.data.id;
  await ctx.a.teacher.patch(`/courses/${id}`, { status: 'published' });
  await ctx.a.admin.put(`/courses/${id}/audience`, { audience: 'public' });
  const guardada = await ctx.a.admin.put(`/courses/${id}/listing`, { ...BASE, ...ficha });
  assert.equal(guardada.status, 200, JSON.stringify(guardada.body));
  await ctx.a.admin.post(`/courses/${id}/listing/review`, { decision: 'publish' });
  return { courseId: id, listingId: guardada.body.data.id };
}

// Modelo de prueba: entiende «páginas web» como HTML y explica con o sin inventos según se pida.
let explicacion = 'Enseña HTML y CSS para principiantes.';
let llamadas = 0;
function modeloDePrueba() {
  setAiProviderForTests({
    complete: async ({ system }) => {
      llamadas += 1;
      if (system.includes('criterios de búsqueda')) return { text: '{"keywords":["paginas web"],"synonyms":["html","css"],"filters":{"level":"beginner"}}' };
      return { text: JSON.stringify({ explanations: [{ id: 0, text: explicacion }] }) };
    },
  });
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.busqueda@prueba.test');
  ctx.platform = await loginAs('operador.busqueda@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Busqueda A');
  ctx.web = await publicar('WEB-1', 'Programación web desde cero', {
    summary: 'Crea tu primera página con HTML y CSS.', description: 'Aprende HTML, CSS y un poco de JavaScript.', objectives: 'Publicar un sitio sencillo.',
    targetAudience: 'Principiantes sin experiencia.', level: 'beginner', priceAmount: 0,
  });
  ctx.ingles = await publicar('ING-1', 'Inglés conversacional', {
    summary: 'Practica conversación en inglés.', description: 'Diálogos y vocabulario cotidiano.', objectives: 'Conversar con fluidez básica.',
    targetAudience: 'Personas con inglés básico.', level: 'intermediate', priceAmount: 20000,
  });
  ctx.excel = await publicar('EXC-1', 'Excel para la oficina', {
    summary: 'Tablas, fórmulas y gráficos.', description: 'Hojas de cálculo para el trabajo diario.', objectives: 'Automatizar reportes con fórmulas.',
    targetAudience: 'Personal administrativo.', level: 'beginner', priceAmount: 0,
  });
  await User.create({ email: 'ana.busqueda@prueba.test', displayName: 'Ana', role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05' });
  ctx.ana = await loginAs('ana.busqueda@prueba.test');
});

afterEach(() => { setAiProviderForTests(null); delete process.env.CATALOG_AI_SEARCH_DAILY_LIMIT; });
after(closeDatabase);

test('sin cuenta: búsqueda por texto sin tildes, con explicación fija', async () => {
  const respuesta = await buscar(null, 'q=programacion%20web');
  assert.equal(respuesta.status, 200, JSON.stringify(respuesta.body));
  const { results, ai } = respuesta.body.data;
  assert.equal(ai.status, 'login');
  assert.equal(results[0].title, 'Programación web desde cero');
  assert.match(results[0].explanation, /^Coincide con: /);
  assert.equal((await buscar(null, 'q=x')).status, 422);
});

test('si la IA falla, funciona la búsqueda por texto y lo avisa', async () => {
  const { AppError } = await import('../src/utils/AppError.js');
  setAiProviderForTests({ complete: async () => { throw new AppError(503, 'AI_UNAVAILABLE', 'Proveedor no disponible.'); } });
  const respuesta = await buscar(ctx.ana, 'q=excel');
  assert.equal(respuesta.body.data.ai.status, 'unavailable');
  assert.equal(respuesta.body.data.ai.used, false);
  assert.equal(respuesta.body.data.results[0].title, 'Excel para la oficina');
});

test('con IA: entiende la consulta, busca en la base y explica con la ficha', async () => {
  modeloDePrueba();
  llamadas = 0;
  const respuesta = await buscar(ctx.ana, 'q=quiero%20hacer%20p%C3%A1ginas%20web');
  const { results, ai } = respuesta.body.data;
  assert.equal(ai.used, true);
  assert.deepEqual(ai.suggestedFilters, { level: 'beginner' });
  assert.deepEqual(results.map((curso) => curso.title), ['Programación web desde cero']);
  assert.equal(results[0].explanation, 'Enseña HTML y CSS para principiantes.');
  assert.equal(results[0].explanationSource, 'ai');
  assert.equal(llamadas, 2);
  // La misma búsqueda sale de la caché: no vuelve a llamar al modelo ni cuenta para el límite.
  const otra = await buscar(ctx.ana, 'q=quiero%20hacer%20paginas%20web');
  assert.equal(otra.body.data.ai.cached, true);
  assert.equal(llamadas, 2);
  // Un filtro elegido por la persona manda sobre el sugerido.
  const filtrada = await buscar(ctx.ana, 'q=quiero%20hacer%20paginas%20web&level=intermediate');
  assert.equal(filtrada.body.data.results.length, 0);
  assert.match(filtrada.body.data.hint, /filtros/);
});

test('una explicación que inventa se descarta', async () => {
  modeloDePrueba();
  explicacion = 'Incluye certificado oficial y 40 horas con la profesora Marta.';
  const respuesta = await buscar(ctx.ana, 'q=sitios%20html');
  assert.equal(respuesta.body.data.results[0].explanationSource, 'match');
  assert.match(respuesta.body.data.results[0].explanation, /^Coincide con: /);
  explicacion = 'Enseña HTML y CSS para principiantes.';
});

test('reglas de las explicaciones', () => {
  const ficha = { course: { title: 'Programación web desde cero' }, summary: 'Crea tu primera página con HTML y CSS.', description: 'HTML, CSS y JavaScript.',
    objectives: 'Publicar un sitio.', targetAudience: 'Principiantes.', requirements: null, institution: { name: 'Colegio Central' }, level: 'beginner', modality: 'virtual' };
  assert.equal(explicacionValida('Ideal para principiantes que quieren aprender HTML y CSS.', ficha, 'web'), true);
  assert.equal(explicacionValida('Dura 12 semanas.', ficha), false);
  assert.equal(explicacionValida('Con certificado al terminar.', ficha), false);
  assert.equal(explicacionValida('Lo imparte Marta Rojas.', ficha), false);
  assert.equal(explicacionValida('Del Colegio Central, sobre HTML.', ficha), true);
  assert.equal(normalizar('Programación  WEB!'), 'programacion web');
});

test('límite diario de búsquedas con IA y aviso honesto', async () => {
  modeloDePrueba();
  process.env.CATALOG_AI_SEARCH_DAILY_LIMIT = String(await CatalogAiSearch.count({ where: { cacheHit: false } }));
  const respuesta = await buscar(ctx.ana, 'q=hojas%20de%20calculo');
  assert.equal(respuesta.body.data.ai.status, 'limit');
  assert.equal(respuesta.body.data.ai.used, false);
});

test('sin resultados: lo dice y cuenta el término sin guardar quién buscó', async () => {
  setAiProviderForTests({ complete: async () => ({ text: '{"keywords":["reposteria"],"synonyms":["pasteleria"],"filters":{}}' }) });
  const respuesta = await buscar(ctx.ana, 'q=reposter%C3%ADa%20avanzada');
  assert.equal(respuesta.body.data.results.length, 0);
  assert.match(respuesta.body.data.hint, /No encontramos/);
  await buscar(null, 'q=reposteria%20avanzada');
  const fila = await CatalogSearchMiss.findOne({ where: { term: 'reposteria avanzada' } });
  assert.equal(fila.count, 2);
  assert.ok(!('userId' in fila.dataValues));
  assert.equal((await ctx.a.admin.get('/platform/catalog-search-misses')).status, 403);
  assert.equal((await ctx.platform.get('/platform/catalog-search-misses')).body.data[0].term, 'reposteria avanzada');
});

test('intereses y recomendaciones con su porqué', async () => {
  assert.equal((await ctx.ana.get('/catalog/recommendations')).body.data.needsInterests, true);
  assert.equal((await ctx.ana.put('/me/interests', { interests: ['x'] })).status, 422);
  const guardados = await ctx.ana.put('/me/interests', { interests: ['inglés', 'Excel', 'inglés'] });
  assert.deepEqual(guardados.body.data.interests, ['inglés', 'Excel']);
  const recomendadas = (await ctx.ana.get('/catalog/recommendations')).body.data.results;
  assert.deepEqual(recomendadas.map((curso) => curso.title).sort(), ['Excel para la oficina', 'Inglés conversacional']);
  assert.match(recomendadas.find((curso) => curso.title === 'Excel para la oficina').reason, /Porque te interesa «Excel»/);
  // Un curso que tomó no se recomienda; sí otros parecidos, con el porqué.
  await ctx.ana.post(`/catalog/${ctx.excel.listingId}/enroll`);
  const despues = (await ctx.ana.get('/catalog/recommendations')).body.data.results;
  assert.ok(!despues.some((curso) => curso.title === 'Excel para la oficina'));
  assert.equal((await ctx.a.student.get('/catalog/recommendations')).status, 403);
  const copia = await ctx.ana.get('/me/data-export');
  assert.deepEqual(copia.body.data.profile.learningInterests, ['inglés', 'Excel']);
});
