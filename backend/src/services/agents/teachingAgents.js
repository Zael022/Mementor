import { z } from 'zod';
import { Assignment, Lesson, Material, Topic } from '../../models/index.js';
import { AGENT_PROMPTS, fill } from '../../prompts/index.js';
import { notFound } from '../../utils/AppError.js';
import { redactPersonalData } from '../../utils/personalData.js';
import { escalarRubrica, normalizarRubrica } from '../../utils/rubricas.js';
import { externalLinks, looksLikeInjection, personalDataLeaks, unsupportedFacts } from '../../utils/outputGuard.js';
import { getCourseAccess } from '../accessService.js';
import { retrievePassages } from '../retrievalService.js';
import { asData } from '../tutorService.js';

// Fase 5b: agentes docentes. Solo se ejecutan desde su flujo (workflowOnly), que guarda el resultado como
// borrador después de validarlo; nada se publica ni se califica sin que el docente lo revise.
const P = AGENT_PROMPTS;
const PROVIDER = 'Proveedor configurado en AI_PROVIDER (nivel según la tarea)';
const id = z.coerce.number().int().positive();

function baseGuard(output, allowedText) {
  if (personalDataLeaks(output, allowedText).length) return { block: 'personal_data' };
  if (externalLinks(output, allowedText).length) return { block: 'external_link' };
  return null;
}
const injectionAlert = (...texts) => (texts.some(looksLikeInjection) ? { alert: 'injection_suspected' } : {});
const passagesText = (passages) => passages.map((passage) => passage.text).join('\n');
const sourcesBlock = (passages) => passages
  .map((passage, index) => `<fuente id="S${index + 1}" titulo="${asData(passage.title)}">\n${asData(passage.text)}\n</fuente>`).join('\n');
const normal = (valor) => String(valor).trim().toLowerCase().replace(/\s+/g, ' ');

async function temaDelCurso(topicId, courseId) {
  if (!topicId) return null;
  const tema = await Topic.findOne({ where: { id: topicId, courseId } });
  if (!tema) throw notFound('El tema indicado no pertenece a este curso.');
  return tema;
}

// 39: examen completo a partir del material del curso. Cada pregunta conserva la cita que la respalda.
const examGenerator = {
  workflowOnly: true, catalog: false, key: 'exam_generator', name: 'Examen borrador',
  purpose: 'Arma un examen de opción múltiple con el material del curso; queda en borrador hasta que el docente lo revisa.',
  roles: ['teacher', 'institution_admin'], inputs: ['Curso', 'Tema', 'Enfoque', 'Cantidad (5 a 20)'], provider: PROVIDER,
  privacy: 'Solo usa material autorizado del curso; no envía datos de estudiantes.',
  inputSchema: z.object({ courseId: id, topicId: id, focus: z.string().trim().min(3).max(200), count: z.coerce.number().int().min(5).max(20).default(10) }),
  async buildContext(user, input) {
    await getCourseAccess(user, input.courseId, { write: true });
    const tema = await temaDelCurso(input.topicId, input.courseId);
    const retrieval = await retrievePassages(input.courseId, `${tema.title} ${input.focus}`);
    const passages = retrieval.passages.slice(0, 10);
    if (passages.length < 2) return { courseId: input.courseId, noEvidence: 'El curso tiene muy poco material sobre ese tema para armar un examen. Sube o publica material antes de generarlo.' };
    return { courseId: input.courseId, data: { focus: input.focus, topic: tema.title, count: input.count }, passages };
  },
  tier: 'avanzado',
  system: P.exam_generator.text.system,
  prompt: ({ data, passages }) => `${sourcesBlock(passages)}\n<dato>Tema: ${asData(data.topic)}\nEnfoque: ${asData(data.focus)}</dato>\n${fill(P.exam_generator.text.task, { count: data.count })}`,
  guard: (output, { passages, data }) => baseGuard(output, `${passagesText(passages)}\n${data.focus}\n${data.topic}`) ?? injectionAlert(passagesText(passages)),
  outputSchema: z.object({
    questions: z.array(z.object({
      prompt: z.string().trim().min(8).max(600),
      options: z.array(z.string().trim().min(1).max(300)).min(3).max(4),
      correctIndex: z.number().int().min(0).max(3),
      explanation: z.string().max(800).default(''),
      citations: z.array(z.string()).default([]),
    }).passthrough()).min(1).max(25),
  }),
  // Se descartan preguntas sin cita válida, con opciones repetidas, con clave fuera de rango, repetidas
  // o con una explicación que trae cifras o negaciones que su fuente no respalda.
  finalize: (result, { passages, data }) => {
    const entregadas = new Set(passages.map((_, indice) => `S${indice + 1}`));
    const vistas = new Set();
    const questions = [];
    for (const pregunta of result.questions) {
      const citas = [...new Set(pregunta.citations)].filter((cita) => entregadas.has(cita));
      if (!citas.length || pregunta.correctIndex >= pregunta.options.length) continue;
      if (new Set(pregunta.options.map(normal)).size !== pregunta.options.length || vistas.has(normal(pregunta.prompt))) continue;
      const citado = citas.map((cita) => passages[Number(cita.slice(1)) - 1].text).join('\n');
      if (unsupportedFacts([pregunta.explanation], citado).length) continue;
      vistas.add(normal(pregunta.prompt));
      questions.push({
        prompt: pregunta.prompt, options: pregunta.options, correctIndex: pregunta.correctIndex, explanation: pregunta.explanation,
        citations: citas.map((cita) => ({ id: cita, title: passages[Number(cita.slice(1)) - 1].title })),
      });
    }
    const final = questions.slice(0, data.count);
    // Un examen de una o dos preguntas no sirve: mejor avisar que guardar algo pobre.
    return final.length >= Math.min(3, data.count) ? { questions: final } : { noEvidence: 'La IA no propuso suficientes preguntas respaldadas por el material del curso. Prueba con otro enfoque o agrega material.' };
  },
};

// 40: plan de clase. Los recursos solo pueden ser lecciones o materiales reales del curso (M1…Mn).
const FASES = ['inicio', 'desarrollo', 'cierre'];
const lessonPlanner = {
  workflowOnly: true, catalog: false, key: 'lesson_planner', name: 'Planificador de clases',
  purpose: 'Propone un plan de clase con objetivos, secuencia con tiempos y comprobación; el docente lo edita.',
  roles: ['teacher', 'institution_admin'], inputs: ['Curso', 'Tema (opcional)', 'Título', 'Objetivos', 'Duración', 'Notas del grupo'], provider: PROVIDER,
  privacy: 'Envía el título, los objetivos, las notas del grupo sin datos personales y los títulos de lecciones y materiales del curso; nunca datos de estudiantes.',
  inputSchema: z.object({
    courseId: id, topicId: id.nullish(), title: z.string().trim().min(3).max(180), objectives: z.string().trim().max(800).nullish(),
    minutes: z.coerce.number().int().min(15).max(240), notes: z.string().trim().max(600).nullish(),
  }),
  async buildContext(user, input) {
    const { course } = await getCourseAccess(user, input.courseId, { write: true });
    const tema = await temaDelCurso(input.topicId, course.id);
    const [lecciones, materiales] = await Promise.all([
      Lesson.findAll({ where: { courseId: course.id, ...(tema ? { topicId: tema.id } : {}) }, attributes: ['id', 'title'], order: [['position', 'ASC']], limit: 15 }),
      Material.findAll({ where: { courseId: course.id }, attributes: ['id', 'title'], order: [['id', 'DESC']], limit: 10 }),
    ]);
    const recursos = [
      ...lecciones.map((leccion) => ({ type: 'lesson', id: leccion.id, title: leccion.title })),
      ...materiales.map((material) => ({ type: 'material', id: material.id, title: material.title })),
    ];
    return {
      courseId: course.id,
      data: {
        course: course.title, topic: tema?.title ?? null, title: input.title, minutes: input.minutes,
        objectives: input.objectives ? redactPersonalData(input.objectives) : null, notes: input.notes ? redactPersonalData(input.notes) : null,
      },
      recursos,
    };
  },
  tier: 'avanzado',
  system: P.lesson_planner.text.system,
  prompt: ({ data, recursos }) => [
    `<dato>Curso: ${asData(data.course)}${data.topic ? `\nTema: ${asData(data.topic)}` : ''}\nClase: ${asData(data.title)}`,
    data.objectives ? `Objetivos del docente: ${asData(data.objectives)}` : null,
    data.notes ? `Notas del grupo: ${asData(data.notes)}` : null,
    '</dato>',
    `<dato>Recursos del curso:\n${recursos.length ? recursos.map((recurso, indice) => `M${indice + 1}. ${recurso.type === 'lesson' ? 'Lección' : 'Material'}: ${asData(recurso.title)}`).join('\n') : '(ninguno)'}</dato>`,
    fill(P.lesson_planner.text.task, { minutes: data.minutes }),
  ].filter(Boolean).join('\n'),
  guard: (output, { data, recursos }) => baseGuard(output, `${data.title}\n${data.objectives ?? ''}\n${data.notes ?? ''}\n${recursos.map((recurso) => recurso.title).join('\n')}`)
    ?? injectionAlert(data.objectives ?? '', data.notes ?? ''),
  outputSchema: z.object({
    title: z.string().trim().min(3).max(180),
    objectives: z.array(z.string().trim().min(3).max(300)).min(1).max(6),
    sequence: z.array(z.object({
      phase: z.string(), minutes: z.coerce.number(), activity: z.string().trim().min(3).max(600), purpose: z.string().max(300).nullish(),
    })).min(2).max(12),
    resources: z.array(z.string()).max(15).default([]),
    check: z.string().trim().min(3).max(600),
    differentiation: z.string().max(600).nullish(),
  }),
  // El servidor cuadra los tiempos con la duración pedida y descarta recursos que no existen en el curso.
  finalize: (result, { data, recursos }) => {
    const fases = result.sequence.map((paso) => ({
      phase: FASES.includes(normal(paso.phase)) ? normal(paso.phase) : 'desarrollo',
      minutes: Number.isFinite(paso.minutes) ? Math.max(1, Math.round(paso.minutes)) : 5,
      activity: paso.activity, purpose: paso.purpose?.trim() || null,
    }));
    const sequence = ajustarTiempos(fases, data.minutes);
    const refs = [...new Set(result.resources)].map((ref) => /^M(\d{1,2})$/.exec(ref)?.[1]).filter(Boolean)
      .map((indice) => recursos[Number(indice) - 1]).filter(Boolean);
    return {
      title: result.title, minutes: data.minutes, objectives: result.objectives, sequence,
      resources: refs.map((recurso) => ({ type: recurso.type, id: recurso.id, title: recurso.title })),
      check: result.check, differentiation: result.differentiation?.trim() || null,
    };
  },
};

// Reparte la duración pedida: si la propuesta se pasa o se queda corta, escala cada actividad y corrige el redondeo al final.
export function ajustarTiempos(pasos, total) {
  const suma = pasos.reduce((acumulado, paso) => acumulado + paso.minutes, 0);
  if (suma === total || !pasos.length) return pasos;
  const escalados = pasos.map((paso) => ({ ...paso, minutes: Math.max(1, Math.round((paso.minutes * total) / suma)) }));
  const diferencia = total - escalados.reduce((acumulado, paso) => acumulado + paso.minutes, 0);
  const mayor = escalados.reduce((indice, paso, posicion) => (paso.minutes > escalados[indice].minutes ? posicion : indice), 0);
  escalados[mayor].minutes = Math.max(1, escalados[mayor].minutes + diferencia);
  return escalados;
}

// 42: rúbrica para una tarea. Solo con las instrucciones de la tarea; el servidor cuadra los puntajes con el máximo.
const rubricGenerator = {
  workflowOnly: true, catalog: false, key: 'rubric_generator', name: 'Rúbrica de la tarea',
  purpose: 'Propone una rúbrica analítica para una tarea; el docente la ajusta y la aprueba.',
  roles: ['teacher', 'institution_admin'], inputs: ['Tarea'], provider: PROVIDER,
  privacy: 'Envía solo el título, las instrucciones y el puntaje de la tarea; ninguna entrega ni dato de estudiantes.',
  inputSchema: z.object({ assignmentId: id }),
  async buildContext(user, input) {
    const tarea = await Assignment.findByPk(input.assignmentId);
    if (!tarea) throw notFound('Tarea no encontrada.');
    await getCourseAccess(user, tarea.courseId, { write: true });
    return { courseId: tarea.courseId, data: { title: tarea.title, instructions: redactPersonalData(tarea.instructions), maxPoints: tarea.maxPoints } };
  },
  tier: 'avanzado',
  system: P.rubric_generator.text.system,
  prompt: ({ data }) => `<dato>Tarea: ${asData(data.title)}\nInstrucciones: ${asData(data.instructions)}\nPuntaje máximo: ${data.maxPoints}</dato>\n${fill(P.rubric_generator.text.task, { maxPoints: data.maxPoints })}`,
  guard: (output, { data }) => baseGuard(output, `${data.title}\n${data.instructions}`) ?? injectionAlert(data.instructions),
  outputSchema: z.object({
    criteria: z.array(z.object({
      name: z.string(), description: z.string().nullish(),
      levels: z.array(z.object({ label: z.string(), points: z.coerce.number(), descriptor: z.string().nullish() })),
    })).min(1).max(10),
  }),
  finalize: (result, { data }) => {
    const { criterios, error } = normalizarRubrica(result.criteria.map((criterio) => ({
      ...criterio, levels: criterio.levels.map((nivel) => ({ ...nivel, points: Math.round(nivel.points) })),
    })));
    const escalados = criterios ? escalarRubrica(criterios, data.maxPoints) : null;
    return escalados ? { criteria: escalados, maxPoints: data.maxPoints } : { noEvidence: error || 'La rúbrica propuesta no cuadraba con el puntaje de la tarea. Intenta de nuevo o escríbela a mano.' };
  },
};

export const TEACHING_AGENTS = {
  exam_generator: examGenerator,
  lesson_planner: lessonPlanner,
  rubric_generator: rubricGenerator,
};
