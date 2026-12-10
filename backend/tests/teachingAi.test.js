import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  closeDatabase, createPlatformAdmin, loginAs, prepareDatabase, publishLesson, setupCourse, setupInstitution, PASSWORD,
} from './helpers.js';
import { AssignmentSubmission, Lesson, User } from '../src/models/index.js';
import { setAiProviderForTests } from '../src/services/aiProvider.js';
import { ajustarTiempos } from '../src/services/agents/teachingAgents.js';
import { escalarRubrica, normalizarRubrica, puntajeMaximo } from '../src/utils/rubricas.js';
import { hashPassword } from '../src/utils/security.js';

// Fase 5b: examen borrador (39), plan de clase (40), guía y ejercicios (41), rúbricas (42) y proyectos (48), con un modelo simulado.
const ctx = {};
const FRACCIONES = 'Las fracciones representan partes de un entero. El numerador indica cuántas partes se toman y el denominador en cuántas partes iguales se divide el entero. El denominador nunca puede ser cero porque no se puede dividir un entero en cero partes.';
const EQUIVALENTES = 'Dos fracciones son equivalentes cuando representan la misma cantidad. Por ejemplo, un medio y dos cuartos son equivalentes. Para obtener una fracción equivalente se multiplica el numerador y el denominador por el mismo número.';

// Proveedor simulado: responde según el agente (se reconoce por su instrucción de sistema) y guarda lo que recibe.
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
const SISTEMA = { examen: 'Armas un examen completo', plan: 'asesor pedagógico', rubrica: 'diseña rúbricas analíticas', retro: 'retroalimentación formativa', proyecto: 'proyectos prácticos', version: 'apoyo pedagógico' };

async function aprendiz(email) {
  await User.create({ email, displayName: 'Aprendiz 5b', role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05' });
  return loginAs(email);
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.f5b@prueba.test');
  ctx.platform = await loginAs('operador.f5b@prueba.test');
  ctx.org = await setupInstitution(ctx.platform, 'Fase5b');
  ctx.course = await setupCourse(ctx.org, 'F5B-1');
  ctx.leccion = await publishLesson(ctx.org.teacher, ctx.course.topicId, 'Fracciones', FRACCIONES);
  await publishLesson(ctx.org.teacher, ctx.course.topicId, 'Fracciones equivalentes', EQUIVALENTES);
  ctx.vacio = await setupCourse(ctx.org, 'F5B-2');
  ctx.otra = await setupInstitution(ctx.platform, 'Ajena5b');
});
afterEach(() => setAiProviderForTests(null));
after(async () => { setAiProviderForTests(null); await closeDatabase(); });

test('reglas puras: la rúbrica se normaliza y escala al puntaje de la tarea; el plan reparte la duración', () => {
  const { criterios } = normalizarRubrica([
    { name: 'Claridad', levels: [{ label: 'Básico', points: 2 }, { label: 'Logrado', points: 6 }] },
    { name: 'Ejemplos', levels: [{ label: 'Logrado', points: 4 }, { label: 'En proceso', points: 1 }] },
  ]);
  assert.equal(criterios[0].levels[0].label, 'Logrado');
  assert.equal(puntajeMaximo(escalarRubrica(criterios, 20)), 20);
  assert.match(normalizarRubrica([{ name: 'Uno', levels: [{ label: 'a', points: 1 }, { label: 'b', points: 1 }] }, { name: 'Dos', levels: [{ label: 'a', points: 1 }, { label: 'b', points: 0 }] }]).error, /distintos/);
  assert.match(normalizarRubrica([{ name: 'Solo', levels: [] }]).error, /entre 2 y 8 criterios/);
  const pasos = ajustarTiempos([{ minutes: 10 }, { minutes: 30 }, { minutes: 20 }], 45);
  assert.equal(pasos.reduce((suma, paso) => suma + paso.minutes, 0), 45);
});

test('39: el examen queda en borrador con citas, descarta preguntas sin respaldo y no se publica sin revisión', async () => {
  const llamadas = modelo({ [SISTEMA.examen]: { questions: [
    { prompt: '¿Qué indica el denominador?', options: ['Las partes tomadas', 'En cuántas partes se divide', 'El entero'], correctIndex: 1, explanation: 'Indica en cuántas partes iguales se divide el entero.', citations: ['S1'] },
    { prompt: '¿Puede el denominador ser cero?', options: ['Sí', 'No', 'A veces'], correctIndex: 1, explanation: 'No se divide en cero partes.', citations: ['S1'] },
    { prompt: '¿Qué hace equivalentes a dos fracciones?', options: ['Representan la misma cantidad', 'Tienen el mismo numerador', 'Son mayores que uno'], correctIndex: 0, explanation: '', citations: ['S2'] },
    { prompt: 'Pregunta sin cita válida', options: ['a', 'b', 'c'], correctIndex: 0, citations: ['S9'] },
    { prompt: 'Opciones repetidas aquí', options: ['a', 'A', 'c'], correctIndex: 0, citations: ['S1'] },
    { prompt: '¿Clave fuera de rango?', options: ['a', 'b', 'c'], correctIndex: 3, citations: ['S1'] },
    { prompt: '¿Qué indica el denominador?', options: ['x', 'y', 'z'], correctIndex: 0, citations: ['S1'] },
  ] } });
  const res = await ctx.org.teacher.post(`/courses/${ctx.course.courseId}/assessments/generate`, { topicId: ctx.course.topicId, focus: 'fracciones y denominador', count: 5 });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const examen = res.body.data.assessment;
  assert.equal(examen.status, 'draft');
  assert.equal(examen.questionCount, 3);
  assert.match(llamadas[0].messages[0].content, /nunca puede ser cero/);

  const detalle = (await ctx.org.teacher.get(`/assessments/${examen.id}`)).body.data;
  assert.equal(detalle.aiGenerated, true);
  assert.equal(detalle.aiReviewedAt, null);
  assert.equal(detalle.questions[0].options.filter((opcion) => opcion.isCorrect).length, 1);
  assert.ok(detalle.questions[0].citations[0].title.startsWith('Fracciones'));

  const sinRevisar = await ctx.org.teacher.post(`/assessments/${examen.id}/publish`);
  assert.equal(sinRevisar.status, 409);
  assert.equal(sinRevisar.body.error.code, 'AI_REVIEW_REQUIRED');
  assert.equal((await ctx.org.student.post(`/assessments/${examen.id}/ai-review`)).status, 403);
  assert.equal((await ctx.otra.teacher.post(`/assessments/${examen.id}/ai-review`)).status, 404);
  assert.equal((await ctx.org.teacher.post(`/assessments/${examen.id}/ai-review`)).status, 200);
  assert.equal((await ctx.org.teacher.post(`/assessments/${examen.id}/publish`)).status, 200);

  // Quien cursa no ve citas, claves ni la marca de revisión.
  const alumno = (await ctx.org.student.get(`/assessments/${examen.id}`)).body.data;
  assert.equal(JSON.stringify(alumno).includes('citations'), false);
  assert.equal('aiGenerated' in alumno, false);
  assert.equal(JSON.stringify(alumno).includes('isCorrect'), false);
});

test('39: sin material del curso no se llama al modelo; otra institución y estudiantes no pueden generar', async () => {
  const llamadas = modelo({ [SISTEMA.examen]: { questions: [] } });
  const vacio = await ctx.org.teacher.post(`/courses/${ctx.vacio.courseId}/assessments/generate`, { topicId: ctx.vacio.topicId, focus: 'fracciones', count: 5 });
  assert.equal(vacio.status, 200, JSON.stringify(vacio.body));
  assert.equal(vacio.body.data.status, 'no_evidence');
  assert.equal(llamadas.length, 0);
  assert.equal((await ctx.org.student.post(`/courses/${ctx.course.courseId}/assessments/generate`, { topicId: ctx.course.topicId, focus: 'fracciones' })).status, 403);
  assert.equal((await ctx.otra.teacher.post(`/courses/${ctx.course.courseId}/assessments/generate`, { topicId: ctx.course.topicId, focus: 'fracciones' })).status, 404);
  // Un tema de otro curso no se acepta.
  assert.equal((await ctx.org.teacher.post(`/courses/${ctx.course.courseId}/assessments/generate`, { topicId: ctx.vacio.topicId, focus: 'fracciones' })).status, 422);
});

test('40: el plan cuadra los tiempos, solo enlaza recursos reales y se convierte en una lección en borrador', async () => {
  const llamadas = modelo({ [SISTEMA.plan]: {
    title: 'Fracciones con material concreto', objectives: ['Reconocer numerador y denominador'],
    sequence: [{ phase: 'Inicio', minutes: 20, activity: 'Pregunta disparadora sobre repartir' }, { phase: 'desarrollo', minutes: 60, activity: 'Trabajo en parejas con tiras de papel' }, { phase: 'cierre', minutes: 20, activity: 'Puesta en común' }],
    resources: ['M1', 'M9'], check: 'Cada estudiante escribe un ejemplo de fracción.', differentiation: 'Tiras ya marcadas para quien lo necesite.',
  } });
  const res = await ctx.org.teacher.post(`/courses/${ctx.course.courseId}/lesson-plans/generate`, {
    topicId: ctx.course.topicId, title: 'Introducción a fracciones', objectives: 'Que distingan numerador y denominador. Contacto: profe@colegio.test', minutes: 50,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const plan = res.body.data.plan;
  assert.equal(plan.aiGenerated, true);
  assert.equal(plan.plan.sequence.reduce((suma, paso) => suma + paso.minutes, 0), 50);
  assert.equal(plan.plan.sequence[0].phase, 'inicio');
  assert.deepEqual(plan.plan.resources.map((recurso) => recurso.title), ['Fracciones']);
  assert.equal(llamadas[0].messages[0].content.includes('profe@colegio.test'), false);

  // El docente edita: los tiempos deben sumar la duración.
  const malo = await ctx.org.teacher.patch(`/lesson-plans/${plan.id}`, { plan: { ...plan.plan, sequence: [{ phase: 'desarrollo', minutes: 10, activity: 'Solo esto' }] } });
  assert.equal(malo.status, 422);
  const bueno = await ctx.org.teacher.patch(`/lesson-plans/${plan.id}`, { plan: { objectives: ['Comparar fracciones'], sequence: [{ phase: 'inicio', minutes: 10, activity: 'Repaso breve' }, { phase: 'desarrollo', minutes: 40, activity: 'Comparar con tiras' }], check: 'Ticket de salida.' } });
  assert.equal(bueno.status, 200, JSON.stringify(bueno.body));
  assert.equal(bueno.body.data.plan.resources.length, 1);

  const leccion = await ctx.org.teacher.post(`/lesson-plans/${plan.id}/lesson`, {});
  assert.equal(leccion.status, 201, JSON.stringify(leccion.body));
  const fila = await Lesson.findByPk(leccion.body.data.lessonId);
  assert.equal(fila.status, 'draft');
  assert.match(fila.bodyMd, /## Objetivos[\s\S]*Comparar fracciones/);
  assert.equal((await ctx.org.teacher.post(`/lesson-plans/${plan.id}/lesson`, {})).status, 409);

  assert.equal((await ctx.org.student.get(`/courses/${ctx.course.courseId}/lesson-plans`)).status, 403);
  assert.equal((await ctx.otra.teacher.get(`/lesson-plans/${plan.id}`)).status, 404);
  assert.equal((await ctx.org.teacher.get(`/courses/${ctx.course.courseId}/lesson-plans`)).body.data.length, 1);
});

test('41: guía y ejercicios usan el flujo de versiones: borrador con citas y visibles solo al aprobarlos', async () => {
  modelo({ [SISTEMA.version]: { content: '1. Explica qué indica el numerador [S1].\n2. ¿Por qué el denominador nunca puede ser cero? [S1]\n\nSoluciones\n1. El numerador indica cuántas partes se toman [S1].\n2. Porque no se puede dividir un entero en cero partes [S1].', citedSourceIds: ['S1'] } });
  const res = await ctx.org.teacher.post(`/lessons/${ctx.leccion}/adaptations`, { kind: 'exercises' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.status, 'draft');
  const antes = (await ctx.org.student.get(`/lessons/${ctx.leccion}/adaptations`)).body.data;
  assert.equal(antes.adaptations.some((item) => item.kind === 'exercises'), false);
  assert.equal((await ctx.org.teacher.patch(`/adaptations/${res.body.data.id}`, { status: 'approved' })).status, 200);
  const despues = (await ctx.org.student.get(`/lessons/${ctx.leccion}/adaptations`)).body.data;
  assert.equal(despues.adaptations.some((item) => item.kind === 'exercises'), true);
  assert.equal((await ctx.org.teacher.post(`/lessons/${ctx.leccion}/adaptations`, { kind: 'inventado' })).status, 422);
});

test('42: la rúbrica se propone, se cuadra con el puntaje, se aprueba y guía la retroalimentación sin publicar notas', async () => {
  const tarea = await ctx.org.teacher.post(`/courses/${ctx.course.courseId}/assignments`, { title: 'Explica fracciones', instructions: 'Explica qué es una fracción con un ejemplo propio.', maxPoints: 20 });
  const tareaId = tarea.body.data.id;
  await ctx.org.teacher.patch(`/assignments/${tareaId}`, { status: 'published' });

  modelo({ [SISTEMA.rubrica]: { criteria: [
    { name: 'Explicación', description: 'Define la fracción', levels: [{ label: 'Logrado', points: 6, descriptor: 'Define con precisión' }, { label: 'En proceso', points: 3, descriptor: 'Define a medias' }, { label: 'Inicial', points: 0, descriptor: 'No define' }] },
    { name: 'Ejemplo', levels: [{ label: 'Logrado', points: 4, descriptor: 'Ejemplo propio y correcto' }, { label: 'Inicial', points: 0, descriptor: 'Sin ejemplo' }] },
  ] } });
  const propuesta = await ctx.org.teacher.post(`/assignments/${tareaId}/rubric/propose`);
  assert.equal(propuesta.status, 200, JSON.stringify(propuesta.body));
  const criterios = propuesta.body.data.criteria;
  assert.equal(puntajeMaximo(criterios), 20);
  // Proponer no guarda nada.
  assert.equal((await ctx.org.teacher.get(`/assignments/${tareaId}/rubric`)).body.data.rubric, null);

  const descuadrada = await ctx.org.teacher.put(`/assignments/${tareaId}/rubric`, { criteria: [criterios[0], { ...criterios[1], levels: [{ label: 'Logrado', points: 1 }, { label: 'Inicial', points: 0 }] }] });
  assert.equal(descuadrada.status, 422);
  const guardada = await ctx.org.teacher.put(`/assignments/${tareaId}/rubric`, { criteria: criterios, aiGenerated: true });
  assert.equal(guardada.status, 200, JSON.stringify(guardada.body));
  assert.equal(guardada.body.data.status, 'draft');
  assert.equal((await ctx.org.student.get(`/assignments/${tareaId}/rubric`)).body.data.rubric, null);
  assert.equal((await ctx.org.student.post(`/assignments/${tareaId}/rubric/approve`)).status, 403);
  assert.equal((await ctx.org.teacher.post(`/assignments/${tareaId}/rubric/approve`)).status, 200);
  const vista = (await ctx.org.student.get(`/assignments/${tareaId}/rubric`)).body.data.rubric;
  assert.equal(vista.criteria.length, 2);
  assert.equal('status' in vista, false);

  // Con rúbrica aprobada, los puntos salen de los niveles elegidos; un nivel inventado queda sin elegir.
  const entrega = await ctx.org.student.post(`/assignments/${tareaId}/submission`, { body: 'Una fracción es una parte de un entero, como un cuarto de pizza.' });
  const llamadas = modelo({ [SISTEMA.retro]: {
    strengths: ['Ejemplo cotidiano'], improvements: ['Nombrar numerador y denominador'], feedback: 'Buen ejemplo; agrega qué indica cada número.',
    suggestedPoints: 999, criteria: [{ ref: 'R1', level: 'En proceso', reason: 'Define a medias.' }, { ref: 'R2', level: 'Excelente', reason: 'Inventado.' }],
  } });
  const retro = await ctx.org.teacher.post('/agents/feedback_assistant/run', { submissionId: entrega.body.data.id });
  assert.equal(retro.status, 200, JSON.stringify(retro.body));
  const resultado = retro.body.data.result;
  assert.equal(resultado.criteria[0].level, 'En proceso');
  assert.equal(resultado.criteria[1].level, null);
  assert.equal(resultado.suggestedPoints, resultado.criteria[0].points);
  assert.equal(resultado.rubricComplete, false);
  assert.match(llamadas[0].messages[0].content, /R1\. Explicación/);
  // La nota no se guarda sola.
  const sinNota = await AssignmentSubmission.findByPk(entrega.body.data.id);
  assert.equal(sinNota.gradePoints, null);
  assert.equal(sinNota.gradedAt, null);

  // Editar deja la rúbrica en borrador otra vez.
  await ctx.org.teacher.put(`/assignments/${tareaId}/rubric`, { criteria: criterios });
  assert.equal((await ctx.org.student.get(`/assignments/${tareaId}/rubric`)).body.data.rubric, null);
  assert.equal((await ctx.otra.teacher.get(`/assignments/${tareaId}/rubric`)).status, 404);
});

test('48: el aprendiz recibe un proyecto con hitos, marca su avance y lo suma a su ruta; nadie más lo ve', async () => {
  const ana = await aprendiz('proyectos.ana@prueba.test');
  const beto = await aprendiz('proyectos.beto@prueba.test');
  const llamadas = modelo({ [SISTEMA.proyecto]: {
    title: 'Ordenador de fotos', brief: 'Un programa que renombra fotos por fecha para practicar archivos y funciones.', deliverable: 'Un script que funcione con una carpeta de prueba.',
    milestones: [{ title: 'Listar los archivos', detail: 'Recorre la carpeta.' }, { title: 'Leer la fecha', detail: null }, { title: 'Renombrar', detail: 'Con un formato fijo.' }, { title: 'Renombrar', detail: 'Repetido' }],
  } });
  const res = await ana.post('/me/projects/generate', { topic: 'Python', idea: 'Algo con mis fotos. Mi correo es ana@casa.test' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const proyecto = res.body.data.project;
  assert.equal(proyecto.milestones.length, 3);
  assert.equal(llamadas[0].messages[0].content.includes('ana@casa.test'), false);

  for (const indice of [0, 1, 2]) await ana.put(`/me/projects/${proyecto.id}/milestones/${indice}`, { done: true });
  const terminado = (await ana.get(`/me/projects/${proyecto.id}`)).body.data;
  assert.equal(terminado.status, 'completed');
  assert.equal(terminado.progress.percent, 100);
  assert.equal((await ana.put(`/me/projects/${proyecto.id}/milestones/7`, { done: true })).status, 422);
  const reabierto = await ana.put(`/me/projects/${proyecto.id}/milestones/2`, { done: false });
  assert.equal(reabierto.body.data.status, 'active');

  const ruta = await ana.post('/me/learning/routes', { title: 'Python práctico', topic: 'Python' });
  const sumado = await ana.post(`/me/projects/${proyecto.id}/route`, { routeId: ruta.body.data.id });
  assert.equal(sumado.status, 200, JSON.stringify(sumado.body));
  const pasos = (await ana.get(`/me/learning/routes/${ruta.body.data.id}`)).body.data.steps;
  assert.equal(pasos.at(-1).kind, 'project');
  assert.equal(pasos.at(-1).aiGenerated, false);

  assert.equal((await beto.get(`/me/projects/${proyecto.id}`)).status, 404);
  assert.equal((await beto.post(`/me/projects/${proyecto.id}/route`, { routeId: ruta.body.data.id })).status, 404);
  assert.equal((await ctx.org.teacher.get('/me/projects')).status, 403);
  assert.equal((await ana.delete(`/me/projects/${proyecto.id}`)).status, 204);
});
