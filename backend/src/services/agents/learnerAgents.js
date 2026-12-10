import { z } from 'zod';
import { LearnerProfile, LearnerSkill, LearningRouteStep, PersonalDocument } from '../../models/index.js';
import { AGENT_PROMPTS, fill } from '../../prompts/index.js';
import { validarBanco } from '../../utils/diagnosticoAdaptativo.js';
import { redactPersonalData } from '../../utils/personalData.js';
import { externalLinks, looksLikeInjection, personalDataLeaks, unsupportedFacts } from '../../utils/outputGuard.js';
import { cursosParaTema } from '../catalogSearchService.js';
import { rankLocal } from '../retrievalService.js';
import { asData, withoutMarkers } from '../tutorService.js';

// Fase 5a: agentes del aprendiz. Solo se ejecutan desde sus flujos (workflowOnly), que guardan o muestran
// el resultado después de validarlo. El modelo nunca elige qué datos lee: el servidor arma el contexto.
const P = AGENT_PROMPTS;
const PROVIDER = 'Proveedor configurado en AI_PROVIDER (nivel según la tarea)';
const id = z.coerce.number().int().positive();

function baseGuard(output, allowedText) {
  if (personalDataLeaks(output, allowedText).length) return { block: 'personal_data' };
  if (externalLinks(output, allowedText).length) return { block: 'external_link' };
  return null;
}
const injectionAlert = (...texts) => (texts.some(looksLikeInjection) ? { alert: 'injection_suspected' } : {});
const NIVEL = { beginner: 'principiante', intermediate: 'intermedio', advanced: 'avanzado' };

// 24: banco de preguntas del diagnóstico. Sin nombre ni correo: solo tema, nivel declarado y objetivos sin datos personales.
const diagnosticGenerator = {
  workflowOnly: true, catalog: false, key: 'diagnostic_generator', name: 'Diagnóstico por intereses',
  purpose: 'Propone un banco de preguntas de un tema para estimar lo que ya sabes; el servidor valida las claves y elige el orden.',
  roles: ['learner'], inputs: ['Tema', 'Nivel declarado'], provider: PROVIDER,
  privacy: 'Envía el tema, tu nivel declarado y tus objetivos sin cédulas, teléfonos, correos ni enlaces.',
  inputSchema: z.object({ topic: z.string().trim().min(2).max(120) }),
  async buildContext(user, input) {
    const perfil = await LearnerProfile.findByPk(user.id);
    return { data: { topic: input.topic, level: perfil?.level ?? null, goals: perfil?.goals ? redactPersonalData(perfil.goals) : null } };
  },
  tier: 'avanzado', maxTokens: 4000, timeoutMs: 60000,
  system: P.diagnostic_generator.text.system,
  prompt: ({ data }) => `<dato>Tema: ${asData(data.topic)}\nNivel declarado: ${data.level ? NIVEL[data.level] : 'sin indicar'}\nObjetivos: ${asData(data.goals || 'sin indicar')}</dato>\n${fill(P.diagnostic_generator.text.task, { perLevel: 4, total: 12 })}`,
  guard: (output, { data }) => baseGuard(output, `${data.topic}\n${data.goals || ''}`) ?? injectionAlert(data.topic, data.goals || ''),
  outputSchema: z.object({
    questions: z.array(z.object({
      type: z.string(), difficulty: z.coerce.number(), skill: z.string(), stem: z.string(),
      options: z.array(z.string()).nullish(), answer: z.any(), explanation: z.string().nullish(),
    }).passthrough()).min(1).max(20),
  }),
  finalize: (result) => {
    const { validas, suficientes } = validarBanco(result.questions);
    return suficientes ? { questions: validas } : { noEvidence: 'La IA no produjo un diagnóstico con claves coherentes para todos los niveles. Intenta de nuevo o declara tu nivel a mano.' };
  },
};

// 25: ruta de estudio. Los cursos solo pueden salir de la lista real del catálogo (C1…Cn).
const learnerRoadmap = {
  workflowOnly: true, catalog: false, key: 'learner_roadmap', name: 'Ruta de aprendizaje',
  purpose: 'Propone una ruta editable según tus habilidades, objetivos y tiempo; solo recomienda cursos reales del catálogo.',
  roles: ['learner'], inputs: ['Tema'], provider: PROVIDER,
  privacy: 'Envía el tema, tu nivel por habilidad, tus objetivos sin datos personales, tu tiempo semanal y fichas públicas del catálogo.',
  inputSchema: z.object({ topic: z.string().trim().min(2).max(120), routeId: id.optional() }),
  async buildContext(user, input) {
    const perfil = await LearnerProfile.findByPk(user.id);
    const habilidades = await LearnerSkill.findAll({ where: { userId: user.id, topic: input.topic }, order: [['score', 'ASC']] });
    const cursos = await cursosParaTema(input.topic, { language: perfil?.language, level: perfil?.level });
    const hechos = input.routeId
      ? (await LearningRouteStep.findAll({ where: { routeId: input.routeId, status: 'done' }, order: [['position', 'ASC']] })).map((paso) => paso.title)
      : [];
    return {
      data: {
        topic: input.topic, level: perfil?.level ?? null, goals: perfil?.goals ? redactPersonalData(perfil.goals) : null,
        weeklyMinutes: perfil?.weeklyMinutes ?? null,
        skills: habilidades.map((fila) => ({ skill: fila.skill, level: fila.level, source: fila.source })),
        courses: cursos.map((curso, indice) => ({ ref: `C${indice + 1}`, title: curso.title, summary: curso.summary, level: curso.level, language: curso.language })),
        done: hechos.slice(0, 30),
      },
      catalogo: cursos,
    };
  },
  tier: 'avanzado', maxTokens: 2500, timeoutMs: 60000,
  system: P.learner_roadmap.text.system,
  prompt: ({ data }) => {
    const { done, ...resto } = data;
    return `<dato>${asData(JSON.stringify(resto))}</dato>${done.length ? `\n<dato>Hechos: ${asData(done.join(' | '))}</dato>` : ''}\n${fill(P.learner_roadmap.text.task, { maxSteps: 12, keep: done.length ? P.learner_roadmap.text.keepNote : '' })}`;
  },
  guard: (output, { data }) => baseGuard(output, JSON.stringify(data)) ?? injectionAlert(JSON.stringify(data.courses), data.goals || ''),
  outputSchema: z.object({
    title: z.string().trim().min(3).max(160),
    steps: z.array(z.object({
      kind: z.enum(['lesson', 'exercise', 'project', 'assessment', 'course']),
      title: z.string().trim().min(3).max(200), detail: z.string().max(800).nullish(),
      minutes: z.coerce.number().nullish(), courseRef: z.string().nullish(),
    })).min(1).max(16),
  }),
  // Un paso de curso sin referencia válida se descarta: nunca se muestra un curso inventado.
  finalize: (result, { catalogo }) => {
    const pasos = result.steps.flatMap((paso) => {
      const indice = /^C(\d{1,2})$/.exec(paso.courseRef || '')?.[1];
      const curso = indice ? catalogo[Number(indice) - 1] : null;
      if (paso.kind === 'course' && !curso) return [];
      const minutos = Number.isFinite(paso.minutes) ? Math.min(600, Math.max(5, Math.round(paso.minutes))) : null;
      return [{ kind: paso.kind, title: paso.title, detail: paso.detail?.trim() || null, minutes: minutos, courseId: paso.kind === 'course' ? curso.courseId : null }];
    }).slice(0, 12);
    return pasos.length >= 3 ? { title: result.title, steps: pasos } : { noEvidence: 'La IA no propuso una ruta válida. Intenta de nuevo o arma la ruta a mano.' };
  },
};

// 46: tarjetas a partir de un texto propio (apunte, documento o texto pegado).
const flashcardGenerator = {
  workflowOnly: true, catalog: false, key: 'flashcard_generator', name: 'Tarjetas de estudio',
  purpose: 'Propone tarjetas de pregunta y respuesta a partir de un texto tuyo; eliges cuáles guardar.',
  roles: ['learner', 'student'], inputs: ['Texto', 'Cantidad'], provider: PROVIDER,
  privacy: 'Envía solo el texto elegido, sin cédulas, teléfonos ni correos.',
  inputSchema: z.object({ text: z.string().trim().min(80).max(12000), count: z.coerce.number().int().min(1).max(20).default(8) }),
  async buildContext(user, input) {
    return { data: { text: redactPersonalData(input.text, { links: false }), count: input.count } };
  },
  tier: 'rapido', maxTokens: 2000,
  system: P.flashcard_generator.text.system,
  prompt: ({ data }) => `<fuente id="S1">\n${asData(data.text)}\n</fuente>\n${fill(P.flashcard_generator.text.task, { count: data.count })}`,
  guard: (output, { data }) => baseGuard(output, data.text) ?? injectionAlert(data.text),
  outputSchema: z.object({ cards: z.array(z.object({ front: z.string().trim().min(2).max(400), back: z.string().trim().min(1).max(800) })).min(1).max(25) }),
  // Se descartan tarjetas repetidas o con cifras y negaciones que el texto no respalda.
  finalize: (result, { data }) => {
    const vistas = new Set();
    const cards = result.cards.filter((card) => {
      const llave = card.front.toLowerCase();
      if (vistas.has(llave)) return false;
      vistas.add(llave);
      return unsupportedFacts([card.front, card.back], data.text).length === 0;
    }).slice(0, data.count);
    return cards.length ? { cards } : { noEvidence: 'Ninguna tarjeta propuesta se apoyaba en el texto, así que no se muestran. Prueba con un texto más largo o más concreto.' };
  },
};

// 47: preguntas sobre los documentos personales. Solo se buscan documentos de la propia persona.
export async function pasajesPersonales(userId, pregunta) {
  const documentos = await PersonalDocument.findAll({ where: { userId }, attributes: ['id', 'title', 'textContent'] });
  const encontrados = rankLocal(documentos.map((doc) => ({ id: doc.id, title: doc.title, text: doc.textContent })), pregunta);
  return encontrados.map((pasaje) => ({ documentId: pasaje.document.id, title: pasaje.document.title, heading: pasaje.heading ?? null, text: pasaje.text.slice(0, 1800) }));
}

const personalTutor = {
  workflowOnly: true, catalog: false, key: 'personal_tutor', name: 'Consulta a mis documentos',
  purpose: 'Responde con citas usando solo los documentos que subiste a tu base personal.',
  roles: ['learner', 'student'], inputs: ['Pregunta'], provider: PROVIDER,
  privacy: 'Envía tu pregunta sin datos personales y los fragmentos de tus documentos que responden a ella; nada de otras personas.',
  inputSchema: z.object({ question: z.string().trim().min(3).max(500) }),
  async buildContext(user, input) {
    const pregunta = redactPersonalData(input.question);
    const passages = await pasajesPersonales(user.id, pregunta);
    if (!passages.length) return { noEvidence: 'Tus documentos no tienen información sobre esa pregunta. Prueba con otras palabras o sube un documento que la trate.' };
    return {
      data: { question: pregunta }, passages,
      sources: passages.map((pasaje, indice) => ({ id: `S${indice + 1}`, documentId: pasaje.documentId, title: pasaje.title, heading: pasaje.heading, excerpt: pasaje.text.slice(0, 280) })),
    };
  },
  tier: 'avanzado', maxTokens: 1200,
  system: P.personal_tutor.text.system,
  prompt: ({ data, passages }) => `${passages.map((pasaje, indice) => `<fuente id="S${indice + 1}" titulo="${asData(pasaje.title)}">\n${asData(pasaje.text)}\n</fuente>`).join('\n')}\n<dato>Pregunta: ${asData(data.question)}</dato>\n${P.personal_tutor.text.task}`,
  guard: (output, { passages, data }) => {
    const fuentes = passages.map((pasaje) => pasaje.text).join('\n');
    return baseGuard(output, `${fuentes}\n${data.question}`)
      ?? (unsupportedFacts([withoutMarkers(output.answer)], fuentes).length ? { block: 'unsupported_claim' } : injectionAlert(fuentes));
  },
  outputSchema: z.object({ answer: z.string().trim().min(2).max(3000), citations: z.array(z.string()).max(12).default([]), enough: z.boolean().default(true) }),
  // Solo cuentan las citas que coinciden con una fuente entregada; una respuesta «suficiente» sin citas no se muestra.
  finalize: (result, { passages }) => {
    const entregadas = new Set(passages.map((_, indice) => `S${indice + 1}`));
    const citas = [...new Set([...result.citations, ...(result.answer.match(/S\d{1,2}/g) || [])])].filter((cita) => entregadas.has(cita));
    if (result.enough && !citas.length) return { noEvidence: 'La respuesta no citaba tus documentos, así que no se muestra. Intenta con una pregunta más concreta.' };
    return { answer: result.answer, citations: citas, enough: result.enough };
  },
};

// 48: proyecto práctico según el tema, el nivel por habilidad, los objetivos y el tiempo de la persona.
const projectGenerator = {
  workflowOnly: true, catalog: false, key: 'project_generator', name: 'Proyecto práctico',
  purpose: 'Propone un proyecto con hitos según tu nivel y tus objetivos; tú lo editas y marcas tu avance.',
  roles: ['learner'], inputs: ['Tema', 'Idea opcional'], provider: PROVIDER,
  privacy: 'Envía el tema, tu idea sin datos personales, tu nivel por habilidad, tus objetivos sin datos personales y tu tiempo semanal.',
  inputSchema: z.object({ topic: z.string().trim().min(2).max(120), idea: z.string().trim().max(400).nullish() }),
  async buildContext(user, input) {
    const perfil = await LearnerProfile.findByPk(user.id);
    const habilidades = await LearnerSkill.findAll({ where: { userId: user.id, topic: input.topic }, order: [['score', 'ASC']] });
    return {
      data: {
        topic: input.topic, idea: input.idea ? redactPersonalData(input.idea) : null, level: perfil?.level ?? null,
        goals: perfil?.goals ? redactPersonalData(perfil.goals) : null, weeklyMinutes: perfil?.weeklyMinutes ?? null,
        skills: habilidades.map((fila) => ({ skill: fila.skill, level: NIVEL[fila.level] ?? fila.level })),
      },
    };
  },
  tier: 'avanzado',
  system: P.project_generator.text.system,
  prompt: ({ data }) => `<dato>${asData(JSON.stringify(data))}</dato>\n${P.project_generator.text.task}`,
  guard: (output, { data }) => baseGuard(output, JSON.stringify(data)) ?? injectionAlert(data.idea || '', data.goals || ''),
  outputSchema: z.object({
    title: z.string().trim().min(3).max(160), brief: z.string().trim().min(20).max(2000), deliverable: z.string().trim().max(500).nullish(),
    milestones: z.array(z.object({ title: z.string().trim().min(3).max(200), detail: z.string().trim().max(600).nullish() })).min(2).max(12),
  }),
  finalize: (result) => {
    const vistas = new Set();
    const milestones = result.milestones.filter((hito) => {
      const llave = hito.title.toLowerCase();
      if (vistas.has(llave)) return false;
      vistas.add(llave);
      return true;
    }).slice(0, 8).map((hito) => ({ title: hito.title, detail: hito.detail?.trim() || null }));
    return milestones.length >= 3
      ? { title: result.title, brief: result.brief, deliverable: result.deliverable?.trim() || null, milestones }
      : { noEvidence: 'La IA propuso muy pocos hitos para un proyecto. Intenta de nuevo o escribe el tuyo.' };
  },
};

export const LEARNER_AGENTS = {
  diagnostic_generator: diagnosticGenerator,
  learner_roadmap: learnerRoadmap,
  flashcard_generator: flashcardGenerator,
  personal_tutor: personalTutor,
  project_generator: projectGenerator,
};
