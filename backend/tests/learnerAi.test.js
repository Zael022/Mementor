import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, PASSWORD } from './helpers.js';
import { AgentRun, FeatureFlag, LearnerDiagnosticItem, User } from '../src/models/index.js';
import { setAiProviderForTests } from '../src/services/aiProvider.js';
import { corregir, elegirSiguiente, resumirHabilidades, siguienteNivel, validarBanco, validarPregunta } from '../src/utils/diagnosticoAdaptativo.js';
import { hashPassword } from '../src/utils/security.js';

// Fase 5a: recorrido, diagnóstico adaptativo, ruta, tarjetas y base personal, con un modelo simulado.
const ctx = {};
const FICHA = {
  summary: 'Aprende Python desde cero con ejercicios guiados.', description: 'Curso abierto de programación en Python.',
  objectives: 'Variables, condiciones y funciones en Python.', targetAudience: 'Personas adultas.', modality: 'virtual', language: 'es', level: 'beginner',
  selfPaced: true, priceAmount: 0, currency: 'CRC',
};

async function aprendiz(email, creado = new Date()) {
  const fila = await User.create({ email, displayName: `Aprendiz ${email.split('@')[0]}`, role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05' });
  if (creado) await User.update({ createdAt: creado }, { where: { id: fila.id }, silent: true });
  return loginAs(email);
}

// Proveedor simulado: guarda lo que recibe y responde según el agente (se reconoce por su system).
function modelo(respuestas) {
  const llamadas = [];
  setAiProviderForTests({
    complete: async (payload) => {
      llamadas.push(payload);
      const clave = Object.keys(respuestas).find((texto) => payload.system.includes(texto));
      const respuesta = respuestas[clave];
      return { text: typeof respuesta === 'function' ? respuesta(payload) : JSON.stringify(respuesta), model: 'modelo-de-prueba', provider: 'prueba', usage: { inputTokens: 50, outputTokens: 50 } };
    },
  });
  return llamadas;
}

// Banco válido: 4 preguntas por nivel, de los cuatro tipos.
function banco() {
  const preguntas = [];
  for (const nivel of [1, 2, 3]) {
    preguntas.push({ type: 'single', difficulty: nivel, skill: 'Variables', stem: `¿Qué guarda una variable? (nivel ${nivel})`, options: ['Un valor', 'Un archivo', 'Una red'], answer: 0, explanation: 'Una variable guarda un valor.' });
    preguntas.push({ type: 'true_false', difficulty: nivel, skill: 'Condiciones', stem: `Un if evalúa una condición (nivel ${nivel})`, answer: true, explanation: 'El if evalúa una condición.' });
    preguntas.push({ type: 'multiple', difficulty: nivel, skill: 'Tipos de datos', stem: `¿Cuáles son tipos de Python? (nivel ${nivel})`, options: ['int', 'str', 'tabla'], answer: [0, 1], explanation: 'int y str son tipos.' });
    preguntas.push({ type: 'open', difficulty: nivel, skill: 'Funciones', stem: `¿Para qué sirve una función? (nivel ${nivel})`, answer: 'Para reutilizar un bloque de código.', explanation: 'Agrupa código reutilizable.' });
  }
  return { questions: preguntas };
}

const SISTEMA = { diag: 'diseñador de diagnósticos', ruta: 'orientador de aprendizaje', tarjetas: 'crea tarjetas de estudio', tutor: 'documentos personales entregados' };

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.f5a@prueba.test');
  ctx.platform = await loginAs('operador.f5a@prueba.test');
  ctx.org = await setupInstitution(ctx.platform, 'Fase5a');
  const curso = await ctx.org.teacher.post('/courses', { code: 'PY-1', title: 'Python desde cero' });
  ctx.cursoId = curso.body.data.id;
  const modulo = await ctx.org.teacher.post(`/courses/${ctx.cursoId}/modules`, { title: 'Bases' });
  await ctx.org.teacher.post(`/modules/${modulo.body.data.id}/topics`, { title: 'Variables' });
  await ctx.org.teacher.patch(`/courses/${ctx.cursoId}`, { status: 'published' });
  await ctx.org.admin.put(`/courses/${ctx.cursoId}/audience`, { audience: 'public' });
  await ctx.org.teacher.put(`/courses/${ctx.cursoId}/listing`, FICHA);
  await ctx.org.admin.post(`/courses/${ctx.cursoId}/listing/review`, { decision: 'publish' });
  ctx.ana = await aprendiz('ana.f5a@prueba.test');
  ctx.beto = await aprendiz('beto.f5a@prueba.test');
  ctx.antigua = await aprendiz('antigua.f5a@prueba.test', new Date(Date.now() - 60 * 24 * 3600 * 1000));
});

afterEach(() => setAiProviderForTests(null));
after(async () => { setAiProviderForTests(null); await closeDatabase(); });

test('reglas del diagnóstico: claves coherentes, nivel adaptativo y resumen sin nota', () => {
  assert.equal(validarPregunta({ type: 'single', difficulty: 1, skill: 'Suma', stem: '¿Cuánto es 2 + 2?', options: ['3', '4', '4 '], answer: 1 }), null, 'opciones repetidas');
  assert.equal(validarPregunta({ type: 'single', difficulty: 1, skill: 'Suma', stem: '¿Cuánto es 2 + 2?', options: ['3', '4', '5'], answer: 3 }), null, 'clave fuera de rango');
  assert.equal(validarPregunta({ type: 'multiple', difficulty: 2, skill: 'Suma', stem: '¿Cuáles suman 4?', options: ['2+2', '1+3', '0+4'], answer: [0, 1, 2] }), null, 'todas correctas');
  assert.equal(validarPregunta({ type: 'true_false', difficulty: 4, skill: 'Suma', stem: '2 + 2 es 4, ¿cierto?', answer: true }), null, 'dificultad fuera de rango');
  assert.ok(validarPregunta({ type: 'true_false', difficulty: 3, skill: 'Suma', stem: '2 + 2 es 4, ¿cierto?', answer: true }));
  assert.equal(validarBanco(banco().questions).suficientes, true);
  assert.equal(validarBanco(banco().questions.filter((pregunta) => pregunta.difficulty !== 3)).suficientes, false);

  assert.equal(siguienteNivel(2, 'correct'), 3);
  assert.equal(siguienteNivel(3, 'correct'), 3);
  assert.equal(siguienteNivel(2, 'partial'), 2);
  assert.equal(siguienteNivel(1, 'unknown'), 1);
  assert.equal(elegirSiguiente([{ difficulty: 1 }, { difficulty: 3 }], 2).difficulty, 1, 'sin nivel actual, primero el más fácil');
  assert.equal(corregir({ type: 'multiple', answer: [0, 1] }, { value: [0] }), 'partial');
  assert.equal(corregir({ type: 'multiple', answer: [0, 1] }, { value: [0, 2] }), 'incorrect');
  assert.equal(corregir({ type: 'single', answer: 1 }, { dontKnow: true }), 'unknown');
  const resumen = resumirHabilidades([
    { skill: 'A', difficulty: 3, outcome: 'correct' }, { skill: 'A', difficulty: 2, outcome: 'correct' },
    { skill: 'B', difficulty: 1, outcome: 'correct' }, { skill: 'B', difficulty: 2, outcome: 'unknown' },
  ]);
  assert.deepEqual(resumen.map((fila) => [fila.skill, fila.level]), [['A', 'advanced'], ['B', 'beginner']]);
});

test('recorrido de bienvenida: solo aprendices nuevos, persiste entre dispositivos y no se repite', async () => {
  const inicial = (await ctx.ana.get('/me/onboarding')).body.data;
  assert.equal(inicial.status, 'not_started');
  assert.equal(inicial.autoStart, true);
  // Cuenta antigua: se ofrece, pero no se abre sola. Estudiante institucional: no aplica.
  assert.equal((await ctx.antigua.get('/me/onboarding')).body.data.autoStart, false);
  const estudiante = (await ctx.org.student.get('/me/onboarding')).body.data;
  assert.equal(estudiante.status, 'not_applicable');
  assert.equal(estudiante.autoStart, false);
  assert.equal((await ctx.org.student.put('/me/onboarding', { status: 'completed', step: 0 })).status, 403);

  await ctx.ana.put('/me/onboarding', { status: 'in_progress', step: 3 });
  // Otro dispositivo (otra sesión): retoma en el mismo paso.
  const otroDispositivo = await loginAs('ana.f5a@prueba.test');
  const retomado = (await otroDispositivo.get('/me/onboarding')).body.data;
  assert.equal(retomado.step, 3);
  assert.equal(retomado.autoStart, true);
  // En pausa no se abre solo; terminado tampoco.
  await ctx.ana.put('/me/onboarding', { status: 'paused', step: 4 });
  assert.equal((await ctx.ana.get('/me/onboarding')).body.data.autoStart, false);
  await ctx.ana.put('/me/onboarding', { status: 'completed', step: 40 });
  const terminado = (await ctx.ana.get('/me/onboarding')).body.data;
  assert.equal(terminado.status, 'completed');
  assert.equal(terminado.step, terminado.steps - 1, 'el paso se recorta');
  assert.equal(terminado.autoStart, false);
  // Reiniciar desde Configuración lo abre de nuevo desde el primer paso.
  const reiniciado = (await ctx.ana.post('/me/onboarding/restart')).body.data;
  assert.deepEqual([reiniciado.status, reiniciado.step, reiniciado.autoStart], ['in_progress', 0, true]);
});

test('diagnóstico: sin clave antes de responder, se adapta, admite «No lo sé», pausa y deja habilidades', async () => {
  // Sin IA configurada: error claro, sin diagnóstico inventado.
  const sinIa = await ctx.ana.post('/me/learning/diagnostics', { topic: 'Python' });
  assert.equal(sinIa.status, 503);
  assert.equal(sinIa.body.error.code, 'AI_NOT_CONFIGURED');

  await ctx.ana.put('/me/learning/profile', { interests: ['Python'], goals: 'Automatizar mi trabajo. Escríbanme a ana@correo.test', level: 'intermediate', language: 'es', weeklyMinutes: 180 });
  const llamadas = modelo({ [SISTEMA.diag]: banco() });
  const creado = await ctx.ana.post('/me/learning/diagnostics', { topic: 'Python' });
  assert.equal(creado.status, 201);
  assert.ok(!llamadas[0].messages[0].content.includes('ana@correo.test'), 'los objetivos van sin correo');
  const id = creado.body.data.diagnostic.id;
  // Uno abierto a la vez.
  assert.equal((await ctx.ana.post('/me/learning/diagnostics', { topic: 'Excel' })).status, 409);
  // Nadie más lo ve.
  assert.equal((await ctx.beto.get(`/me/learning/diagnostics/${id}`)).status, 404);

  let estado = (await ctx.ana.get(`/me/learning/diagnostics/${id}`)).body.data;
  assert.equal(estado.current.difficulty, 2, 'nivel intermedio declarado empieza en 2');
  assert.ok(!('answer' in estado.current) && !JSON.stringify(estado).includes('key'), 'la clave no viaja antes de responder');

  // Pausa: no se puede responder hasta retomar.
  await ctx.ana.patch(`/me/learning/diagnostics/${id}`, { status: 'paused' });
  assert.equal((await ctx.ana.post(`/me/learning/diagnostics/${id}/items/${estado.current.id}/answer`, { dontKnow: true })).status, 409);
  await ctx.ana.patch(`/me/learning/diagnostics/${id}`, { status: 'in_progress' });

  // Responde bien según el tipo hasta terminar; la primera vez dice «No lo sé».
  let primera = true;
  for (let vuelta = 0; vuelta < 10 && estado.status !== 'completed'; vuelta += 1) {
    const actual = estado.current;
    const ruta = `/me/learning/diagnostics/${id}/items/${actual.id}`;
    const nivelAntes = estado.currentDifficulty;
    if (primera) {
      const resp = (await ctx.ana.post(`${ruta}/answer`, { dontKnow: true })).body.data;
      assert.equal(resp.feedback.outcome, 'unknown');
      assert.ok(resp.feedback.explanation);
      assert.equal(resp.diagnostic.currentDifficulty, Math.max(1, nivelAntes - 1), 'baja un nivel');
      primera = false;
    } else if (actual.type === 'open') {
      const abierta = (await ctx.ana.post(`${ruta}/answer`, { value: 'Para reutilizar código' })).body.data;
      assert.equal(abierta.awaitingSelfAssessment, true);
      assert.match(abierta.reference, /reutilizar/);
      assert.equal((await ctx.ana.post(`${ruta}/answer`, { value: 'otra' })).status, 409, 'no se responde dos veces');
      await ctx.ana.post(`${ruta}/self`, { outcome: 'correct' });
    } else {
      const valor = { single: 0, true_false: true, multiple: [0, 1] }[actual.type];
      const resp = (await ctx.ana.post(`${ruta}/answer`, { value: valor })).body.data;
      assert.equal(resp.feedback.outcome, 'correct');
    }
    estado = (await ctx.ana.get(`/me/learning/diagnostics/${id}`)).body.data;
  }
  assert.equal(estado.status, 'completed');
  assert.equal(estado.answered, 8);
  assert.ok(estado.summary.skills.length >= 1);
  const habilidades = (await ctx.ana.get('/me/learning/skills')).body.data;
  assert.ok(habilidades.every((fila) => fila.source === 'diagnostic' && fila.topic === 'Python'));
  assert.equal(await LearnerDiagnosticItem.count({ where: { diagnosticId: id, presentedAt: null } }), 4, 'solo se presentan 8 de 12');

  // Perfil manual (por ejemplo, cuando la IA falla): no necesita el modelo.
  const manual = await ctx.beto.put('/me/learning/skills', { topic: 'Excel', skills: [{ skill: 'Fórmulas', level: 'beginner' }] });
  assert.equal(manual.status, 200);
  assert.equal(manual.body.data[0].source, 'manual');
  // Un estudiante institucional no usa esta sección.
  assert.equal((await ctx.org.student.get('/me/learning/profile')).status, 403);
});

test('diagnóstico: un banco incoherente no se guarda y se informa', async () => {
  modelo({ [SISTEMA.diag]: { questions: banco().questions.filter((pregunta) => pregunta.difficulty === 1) } });
  const resp = await ctx.beto.post('/me/learning/diagnostics', { topic: 'Excel' });
  assert.equal(resp.status, 200);
  assert.equal(resp.body.data.status, 'no_evidence');
  assert.equal((await ctx.beto.get('/me/learning/diagnostics')).body.data.length, 0);
});

test('ruta: solo cursos reales del catálogo, contenido de IA marcado, editable y adaptable', async () => {
  const llamadas = modelo({
    [SISTEMA.ruta]: (payload) => {
      const adaptar = payload.messages[0].content.includes('Hechos:');
      return JSON.stringify({
        title: 'Python para automatizar',
        steps: adaptar
          ? [{ kind: 'project', title: 'Automatiza un reporte', minutes: 120 }, { kind: 'exercise', title: 'Ejercicios de funciones', minutes: 45 }, { kind: 'assessment', title: 'Repite el diagnóstico', minutes: 20 }]
          : [
            { kind: 'course', title: 'Toma el curso', courseRef: 'C1', minutes: 600 },
            { kind: 'course', title: 'Curso inventado', courseRef: 'C9', minutes: 60 },
            { kind: 'lesson', title: 'Repasa funciones', detail: 'Parámetros y retorno.', minutes: 2 },
            { kind: 'exercise', title: 'Practica condiciones', minutes: 30 },
            { kind: 'project', title: 'Calculadora de gastos', minutes: 90 },
          ],
      });
    },
  });
  const creada = await ctx.ana.post('/me/learning/routes/generate', { topic: 'Python' });
  assert.equal(creada.status, 201);
  const ruta = creada.body.data.route;
  assert.ok(llamadas[0].messages[0].content.includes('Python desde cero'), 'recibe el curso real del catálogo');
  assert.equal(ruta.steps.length, 4, 'el curso inventado se descarta');
  const pasoCurso = ruta.steps.find((paso) => paso.kind === 'course');
  assert.equal(pasoCurso.course.id, ctx.cursoId);
  assert.equal(pasoCurso.aiGenerated, false, 'un curso del catálogo es un recurso real');
  assert.ok(ruta.steps.filter((paso) => paso.kind !== 'course').every((paso) => paso.aiGenerated));
  assert.equal(ruta.steps.find((paso) => paso.title === 'Repasa funciones').minutes, 5, 'minutos acotados');

  // Editar, marcar hecho y agregar un paso propio.
  const leccion = ruta.steps.find((paso) => paso.title === 'Repasa funciones');
  let actual = (await ctx.ana.patch(`/me/learning/routes/${ruta.id}/steps/${leccion.id}`, { status: 'done', title: 'Repasa funciones y retorno' })).body.data;
  assert.equal(actual.progress.done, 1);
  assert.equal(actual.steps.find((paso) => paso.id === leccion.id).aiGenerated, false, 'reescrito por la persona');
  actual = (await ctx.ana.post(`/me/learning/routes/${ruta.id}/steps`, { title: 'Leer documentación oficial', minutes: 30 })).body.data;
  const propio = actual.steps.at(-1);
  assert.equal(propio.aiGenerated, false);
  // Reordenar exige la lista completa.
  assert.equal((await ctx.ana.put(`/me/learning/routes/${ruta.id}/order`, { order: [propio.id] })).status, 422);
  const orden = [propio.id, ...actual.steps.filter((paso) => paso.id !== propio.id).map((paso) => paso.id)];
  actual = (await ctx.ana.put(`/me/learning/routes/${ruta.id}/order`, { order: orden })).body.data;
  assert.equal(actual.steps[0].id, propio.id);

  // Adaptar: se conservan lo hecho y lo propio; los pendientes de la IA se reemplazan.
  actual = (await ctx.ana.post(`/me/learning/routes/${ruta.id}/adapt`)).body.data.route;
  assert.ok(llamadas.at(-1).messages[0].content.includes('Repasa funciones y retorno'), 'el modelo recibe lo hecho');
  const titulos = actual.steps.map((paso) => paso.title);
  assert.ok(titulos.includes('Leer documentación oficial') && titulos.includes('Repasa funciones y retorno') && titulos.includes('Automatiza un reporte'));
  assert.ok(!titulos.includes('Practica condiciones'));
  assert.deepEqual(actual.steps.map((paso) => paso.position), actual.steps.map((_, indice) => indice + 1));

  // Privada: otra persona no la ve ni la cambia.
  assert.equal((await ctx.beto.get(`/me/learning/routes/${ruta.id}`)).status, 404);
  assert.equal((await ctx.beto.patch(`/me/learning/routes/${ruta.id}`, { status: 'archived' })).status, 404);
  // Ruta manual sin IA.
  setAiProviderForTests(null);
  const manual = await ctx.beto.post('/me/learning/routes', { title: 'Mi ruta de Excel', topic: 'Excel' });
  assert.equal(manual.status, 201);
  assert.equal(manual.body.data.generatedBy, 'manual');
});

test('tarjetas: propuestas de la IA respaldadas por el texto, edición y repaso espaciado', async () => {
  const nota = await ctx.ana.post('/me/notes', { title: 'Fotosíntesis', body: 'La fotosíntesis ocurre en los cloroplastos. Las plantas usan luz, agua y dióxido de carbono para producir glucosa y liberar oxígeno.' });
  modelo({
    [SISTEMA.tarjetas]: { cards: [
      { front: '¿Dónde ocurre la fotosíntesis?', back: 'En los cloroplastos.' },
      { front: '¿Qué libera la planta?', back: 'Oxígeno.' },
      { front: '¿Cuántas horas dura?', back: 'Dura 12 horas.' },
    ] },
  });
  const propuestas = await ctx.ana.post('/me/flashcards/generate', { noteId: nota.body.data.id, count: 5 });
  assert.equal(propuestas.status, 200);
  assert.equal(propuestas.body.data.cards.length, 2, 'la tarjeta con una cifra inventada se descarta');
  // El apunte de otra persona no sirve de fuente.
  assert.equal((await ctx.beto.post('/me/flashcards/generate', { noteId: nota.body.data.id })).status, 404);
  assert.equal((await ctx.ana.post('/me/flashcards/generate', { noteId: nota.body.data.id, text: 'x' })).status, 422);

  const mazo = (await ctx.ana.post('/me/flashcards/decks', { title: 'Biología' })).body.data;
  const guardado = (await ctx.ana.post(`/me/flashcards/decks/${mazo.id}/cards`, { cards: propuestas.body.data.cards.map((card) => ({ ...card, aiGenerated: true })) })).body.data;
  assert.equal(guardado.cards.length, 2);
  assert.ok(guardado.cards.every((card) => card.aiGenerated && card.status === 'new'));
  const editada = (await ctx.ana.patch(`/me/flashcards/${guardado.cards[0].id}`, { back: 'En los cloroplastos de las hojas.' })).body.data;
  assert.equal(editada.aiGenerated, false);

  const hoy = (await ctx.ana.get('/me/flashcards/due')).body.data;
  assert.equal(hoy.cards.length, 2);
  const bien = (await ctx.ana.post(`/me/flashcards/${hoy.cards[0].id}/review`, { grade: 3 })).body.data;
  assert.equal(bien.status, 'scheduled');
  assert.ok(bien.scheduledDays >= 1);
  assert.equal((await ctx.ana.get('/me/flashcards/due')).body.data.cards.length, 1);
  assert.equal((await ctx.ana.post(`/me/flashcards/${hoy.cards[0].id}/review`, { grade: 5 })).status, 422);
  // Privadas.
  assert.equal((await ctx.beto.post(`/me/flashcards/${hoy.cards[0].id}/review`, { grade: 3 })).status, 404);
  assert.equal((await ctx.beto.get(`/me/flashcards/decks/${mazo.id}`)).status, 404);
  assert.equal((await ctx.org.teacher.get('/me/flashcards/decks')).status, 403);
  // El estudiante institucional también tiene tarjetas.
  assert.equal((await ctx.org.student.post('/me/flashcards/decks', { title: 'Mis repasos' })).status, 201);
});

test('base personal: apagada por defecto; encendida, aislada por persona, con citas y cuota', async () => {
  const apagada = (await ctx.ana.get('/me/knowledge')).body.data;
  assert.equal(apagada.enabled, false);
  assert.equal((await ctx.ana.post('/me/knowledge/documents', { title: 'Notas', text: 'x'.repeat(100) })).status, 403);

  await FeatureFlag.create({ flagKey: 'personal_rag', enabled: true, institutionId: null });
  const doc = await ctx.ana.post('/me/knowledge/documents', {
    title: 'Mi resumen de redes',
    text: 'Una dirección IP identifica a un equipo en la red. El protocolo DNS traduce nombres de dominio a direcciones IP. El router conecta redes distintas.',
  });
  assert.equal(doc.status, 201);
  // Archivo: solo se guarda el texto.
  const archivo = await ctx.ana.agent.post('/api/v1/me/knowledge/files').set('x-csrf-token', ctx.ana.csrf)
    .attach('file', Buffer.from('El protocolo HTTP usa el puerto 80 y HTTPS usa el puerto 443 para conexiones cifradas.'), { filename: 'puertos.txt', contentType: 'text/plain' });
  assert.equal(archivo.status, 201);
  assert.equal(archivo.body.data.fileName, 'puertos.txt');

  const llamadas = modelo({ [SISTEMA.tutor]: { answer: 'El DNS traduce nombres de dominio a direcciones IP [S1].', citations: ['S1', 'S7'], enough: true } });
  const respuesta = (await ctx.ana.post('/me/knowledge/ask', { question: '¿Qué hace el protocolo DNS?' })).body.data;
  assert.equal(respuesta.status, 'completed');
  assert.deepEqual(respuesta.sources.map((fuente) => fuente.title), ['Mi resumen de redes']);
  // Otra persona no encuentra nada en documentos ajenos y no se llama al modelo.
  const antes = llamadas.length;
  const ajena = (await ctx.beto.post('/me/knowledge/ask', { question: '¿Qué hace el protocolo DNS?' })).body.data;
  assert.equal(ajena.status, 'no_evidence');
  assert.equal(llamadas.length, antes);
  assert.equal((await ctx.beto.get(`/me/knowledge/documents/${doc.body.data.id}`)).status, 404);
  assert.equal((await ctx.beto.delete(`/me/knowledge/documents/${doc.body.data.id}`)).status, 404);

  // Una afirmación con una cifra que no está en las fuentes se bloquea.
  modelo({ [SISTEMA.tutor]: { answer: 'El DNS usa el puerto 53 [S1].', citations: ['S1'], enough: true } });
  assert.equal((await ctx.ana.post('/me/knowledge/ask', { question: '¿Qué hace el protocolo DNS?' })).status, 422);

  // Tarjetas desde un documento propio.
  modelo({ [SISTEMA.tarjetas]: { cards: [{ front: '¿Qué hace el DNS?', back: 'Traduce nombres de dominio a direcciones IP.' }] } });
  assert.equal((await ctx.ana.post('/me/flashcards/generate', { documentId: doc.body.data.id })).body.data.cards.length, 1);

  // La cuota diaria de IA se respeta (también para quien no tiene institución).
  process.env.AGENT_DAILY_LIMIT_PER_USER = String(await AgentRun.count({ where: { userId: ctx.ana.user.id } }));
  try {
    assert.equal((await ctx.ana.post('/me/knowledge/ask', { question: '¿Qué hace el protocolo DNS?' })).status, 429);
  } finally {
    delete process.env.AGENT_DAILY_LIMIT_PER_USER;
  }
  // La bitácora no guarda el contenido.
  assert.ok((await ctx.ana.delete(`/me/knowledge/documents/${doc.body.data.id}`)).status === 204);
});
