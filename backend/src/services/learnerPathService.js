import { Op } from 'sequelize';
import {
  CatalogListing, Course, Enrollment, LearnerDiagnostic, LearnerDiagnosticItem, LearnerProfile, LearnerSkill, LearningRoute, LearningRouteStep, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import {
  DIFICULTAD_INICIAL, PREGUNTAS_POR_DIAGNOSTICO, corregir, elegirSiguiente, resumirHabilidades, siguienteNivel,
} from '../utils/diagnosticoAdaptativo.js';
import { runAgent } from './agents/agentRunner.js';
import { getInterests, setInterests } from './catalogSearchService.js';
import { recordAudit } from './auditService.js';

// Fase 5a (24 y 25): perfil voluntario, diagnóstico adaptativo por intereses, habilidades y rutas editables.
// Nada de esto es una nota ni bloquea el aprendizaje: la persona puede posponer, declarar su nivel o armar su ruta a mano.
export const MAX_RUTAS_ACTIVAS = 5;
export const MAX_PASOS = 30;
const ABIERTOS = ['in_progress', 'paused', 'postponed'];
const json = (texto, defecto = null) => { try { return texto ? JSON.parse(texto) : defecto; } catch { return defecto; } };

function soloAprendiz(user) {
  if (user.role !== 'learner') throw forbidden('Esta sección es para aprendices.');
}

// ---------- Perfil ----------

export async function perfil(user) {
  soloAprendiz(user);
  const fila = await LearnerProfile.findByPk(user.id);
  const { interests } = await getInterests(user);
  return {
    interests, goals: fila?.goals ?? null, level: fila?.level ?? null, language: fila?.language ?? null, weeklyMinutes: fila?.weeklyMinutes ?? null,
  };
}

// Todo es opcional; un campo vacío borra el dato.
export async function guardarPerfil(user, datos) {
  soloAprendiz(user);
  if (datos.interests !== undefined) await setInterests(user, datos.interests);
  const valores = {};
  for (const campo of ['goals', 'level', 'language', 'weeklyMinutes']) if (datos[campo] !== undefined) valores[campo] = datos[campo] === '' ? null : datos[campo];
  const [fila] = await LearnerProfile.findOrCreate({ where: { userId: user.id }, defaults: { userId: user.id } });
  if (Object.keys(valores).length) await fila.update(valores);
  return perfil(user);
}

// ---------- Diagnóstico adaptativo ----------

const opcionesDe = (item) => json(item.optionsJson, null);
const claveDe = (item) => json(item.keyJson);

// La pregunta que ve la persona: nunca incluye la clave hasta que responde.
const preguntaDto = (item) => ({
  id: item.id, position: item.position, type: item.type, difficulty: item.difficulty, skill: item.skill, stem: item.stem,
  options: item.type === 'true_false' ? ['Verdadero', 'Falso'] : opcionesDe(item),
  answered: Boolean(item.answeredAt), awaitingSelfAssessment: item.type === 'open' && Boolean(item.responseJson) && !item.outcome,
});

// Lo que se muestra después de responder: resultado, clave y explicación.
const retroDto = (item) => {
  const clave = claveDe(item);
  return {
    itemId: item.id, outcome: item.outcome, type: item.type, explanation: item.explanation,
    correct: item.type === 'true_false' ? (clave ? 'Verdadero' : 'Falso') : clave,
    response: json(item.responseJson),
  };
};

const diagnosticoDto = (diag) => ({
  id: diag.id, topic: diag.topic, status: diag.status, answered: diag.answered, maxQuestions: diag.maxQuestions,
  currentDifficulty: diag.currentDifficulty, startedAt: diag.createdAt, completedAt: diag.completedAt,
  summary: json(diag.summaryJson), aiGenerated: true,
});

async function diagnosticoPropio(user, id, transaction) {
  const diag = await LearnerDiagnostic.findOne({ where: { id, userId: user.id }, transaction, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) });
  if (!diag) throw notFound('Diagnóstico no encontrado.');
  return diag;
}

export async function listarDiagnosticos(user) {
  soloAprendiz(user);
  const filas = await LearnerDiagnostic.findAll({ where: { userId: user.id, status: { [Op.ne]: 'abandoned' } }, order: [['createdAt', 'DESC']], limit: 30 });
  return filas.map(diagnosticoDto);
}

// Crea el diagnóstico con un banco que propone la IA y valida el servidor. Sin IA, error claro (y queda el perfil manual).
export async function iniciarDiagnostico(user, { topic }) {
  soloAprendiz(user);
  const abierto = await LearnerDiagnostic.findOne({ where: { userId: user.id, status: ABIERTOS } });
  if (abierto) throw conflict('DIAGNOSTIC_OPEN', `Ya tienes un diagnóstico sin terminar sobre «${abierto.topic}». Retómalo o descártalo antes de empezar otro.`);
  const perfilActual = await LearnerProfile.findByPk(user.id);
  const generado = await runAgent(user, 'diagnostic_generator', { topic }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, diagnostic: null };
  const inicio = DIFICULTAD_INICIAL[perfilActual?.level] ?? 2;
  const diag = await sequelize.transaction(async (transaction) => {
    const creado = await LearnerDiagnostic.create({
      userId: user.id, topic: topic.trim(), status: 'in_progress', startDifficulty: inicio, currentDifficulty: inicio,
      maxQuestions: Math.min(PREGUNTAS_POR_DIAGNOSTICO, generado.result.questions.length), promptVersion: `run:${generado.runId}`,
    }, { transaction });
    await LearnerDiagnosticItem.bulkCreate(generado.result.questions.map((pregunta) => ({
      diagnosticId: creado.id, type: pregunta.type, difficulty: pregunta.difficulty, skill: pregunta.skill, stem: pregunta.stem,
      optionsJson: pregunta.options ? JSON.stringify(pregunta.options) : null, keyJson: JSON.stringify(pregunta.answer), explanation: pregunta.explanation,
    })), { transaction });
    return creado;
  });
  return { status: 'completed', diagnostic: diagnosticoDto(diag) };
}

// Estado con la pregunta actual (la que está presentada sin responder, o la siguiente según las reglas).
export async function verDiagnostico(user, id) {
  soloAprendiz(user);
  return sequelize.transaction(async (transaction) => {
    const diag = await diagnosticoPropio(user, id, transaction);
    const items = await LearnerDiagnosticItem.findAll({ where: { diagnosticId: diag.id }, order: [['position', 'ASC'], ['id', 'ASC']], transaction });
    const respondidas = items.filter((item) => item.answeredAt && item.outcome);
    let actual = items.find((item) => item.presentedAt && !(item.answeredAt && item.outcome)) ?? null;
    if (!actual && diag.status === 'in_progress' && diag.answered < diag.maxQuestions) {
      actual = elegirSiguiente(items.filter((item) => !item.presentedAt), diag.currentDifficulty);
      if (actual) await actual.update({ presentedAt: clock.now(), position: diag.answered + 1 }, { transaction });
      else await terminar(diag, items, transaction);
    }
    return {
      ...diagnosticoDto(diag),
      current: diag.status === 'completed' ? null : (actual ? preguntaDto(actual) : null),
      pendingFeedback: actual?.type === 'open' && actual.responseJson && !actual.outcome ? { reference: claveDe(actual), explanation: actual.explanation } : null,
      history: respondidas.map(retroDto).map((retro, indice) => ({ ...retro, stem: respondidas[indice].stem, skill: respondidas[indice].skill })),
    };
  });
}

async function terminar(diag, items, transaction) {
  const habilidades = resumirHabilidades(items.filter((item) => item.outcome));
  await diag.update({ status: 'completed', completedAt: clock.now(), summaryJson: JSON.stringify({ skills: habilidades }) }, { transaction });
  // Las habilidades del diagnóstico reemplazan a las anteriores del mismo tema (las manuales se conservan si no se midieron).
  for (const habilidad of habilidades) {
    const previa = await LearnerSkill.findOne({ where: { userId: diag.userId, topic: diag.topic, skill: habilidad.skill }, transaction });
    const valores = { level: habilidad.level, score: habilidad.score, source: 'diagnostic', diagnosticId: diag.id };
    if (previa) await previa.update(valores, { transaction });
    else await LearnerSkill.create({ userId: diag.userId, topic: diag.topic, skill: habilidad.skill, ...valores }, { transaction });
  }
}

async function registrarResultado(diag, item, outcome, transaction) {
  await item.update({ outcome, answeredAt: item.answeredAt ?? clock.now() }, { transaction });
  await diag.update({ answered: diag.answered + 1, currentDifficulty: siguienteNivel(diag.currentDifficulty, outcome) }, { transaction });
  if (diag.answered >= diag.maxQuestions) {
    const items = await LearnerDiagnosticItem.findAll({ where: { diagnosticId: diag.id }, transaction });
    await terminar(diag, items, transaction);
  }
}

function comprobarRespuesta(item, respuesta) {
  if (respuesta.dontKnow) return;
  const opciones = opcionesDe(item) || [];
  if (item.type === 'single' && !(Number.isInteger(respuesta.value) && respuesta.value >= 0 && respuesta.value < opciones.length)) throw invalid('Elige una opción.');
  if (item.type === 'multiple' && !(Array.isArray(respuesta.value) && respuesta.value.length && respuesta.value.every((v) => Number.isInteger(v) && v >= 0 && v < opciones.length))) throw invalid('Elige al menos una opción.');
  if (item.type === 'true_false' && typeof respuesta.value !== 'boolean') throw invalid('Elige verdadero o falso.');
  if (item.type === 'open' && !(typeof respuesta.value === 'string' && respuesta.value.trim().length >= 1 && respuesta.value.length <= 1500)) throw invalid('Escribe tu respuesta (hasta 1500 caracteres).');
}

// Responde la pregunta presentada. Las abiertas muestran la respuesta de referencia y piden autoevaluación.
export async function responder(user, id, itemId, respuesta) {
  soloAprendiz(user);
  return sequelize.transaction(async (transaction) => {
    const diag = await diagnosticoPropio(user, id, transaction);
    if (diag.status !== 'in_progress') throw conflict('DIAGNOSTIC_NOT_ACTIVE', 'Retoma el diagnóstico para seguir respondiendo.');
    const item = await LearnerDiagnosticItem.findOne({ where: { id: itemId, diagnosticId: diag.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item || !item.presentedAt) throw notFound('Pregunta no encontrada.');
    if (item.answeredAt || item.responseJson) throw conflict('ALREADY_ANSWERED', 'Esta pregunta ya tiene respuesta.');
    comprobarRespuesta(item, respuesta);
    const guardada = respuesta.dontKnow ? { dontKnow: true } : { value: item.type === 'open' ? respuesta.value.trim() : respuesta.value };
    await item.update({ responseJson: JSON.stringify(guardada) }, { transaction });
    if (item.type === 'open' && !respuesta.dontKnow) {
      return { awaitingSelfAssessment: true, reference: claveDe(item), explanation: item.explanation };
    }
    const outcome = corregir({ type: item.type, answer: claveDe(item) }, guardada);
    await registrarResultado(diag, item, outcome, transaction);
    return { feedback: retroDto(item), diagnostic: diagnosticoDto(diag) };
  });
}

// Autoevaluación de una pregunta abierta después de ver la respuesta de referencia.
export async function autoevaluar(user, id, itemId, outcome) {
  soloAprendiz(user);
  if (!['correct', 'partial', 'incorrect'].includes(outcome)) throw invalid('Elige cómo te fue.');
  return sequelize.transaction(async (transaction) => {
    const diag = await diagnosticoPropio(user, id, transaction);
    if (diag.status !== 'in_progress') throw conflict('DIAGNOSTIC_NOT_ACTIVE', 'Retoma el diagnóstico para seguir respondiendo.');
    const item = await LearnerDiagnosticItem.findOne({ where: { id: itemId, diagnosticId: diag.id, type: 'open' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item || !item.responseJson || item.outcome) throw conflict('NOT_AWAITING', 'Esta pregunta no espera una autoevaluación.');
    await registrarResultado(diag, item, outcome, transaction);
    return { feedback: retroDto(item), diagnostic: diagnosticoDto(diag) };
  });
}

// Pausar, retomar, posponer o descartar. Completar solo ocurre al responder.
export async function cambiarEstadoDiagnostico(user, id, status) {
  soloAprendiz(user);
  const permitidos = { paused: ['in_progress'], postponed: ['in_progress', 'paused'], in_progress: ['paused', 'postponed'], abandoned: ABIERTOS };
  if (!permitidos[status]) throw invalid('Estado no válido.');
  const diag = await diagnosticoPropio(user, id);
  if (!permitidos[status].includes(diag.status)) throw conflict('INVALID_TRANSITION', 'El diagnóstico no puede pasar a ese estado.');
  await diag.update({ status });
  return diagnosticoDto(diag);
}

// ---------- Habilidades ----------

const habilidadDto = (fila) => ({ id: fila.id, topic: fila.topic, skill: fila.skill, level: fila.level, score: fila.score, source: fila.source, updatedAt: fila.updatedAt });

export async function habilidades(user) {
  soloAprendiz(user);
  const filas = await LearnerSkill.findAll({ where: { userId: user.id }, order: [['topic', 'ASC'], ['skill', 'ASC']] });
  return filas.map(habilidadDto);
}

// Perfil manual: la persona declara su nivel por habilidad (sirve cuando la IA falla o prefiere no hacer el diagnóstico).
export async function declararHabilidades(user, { topic, skills }) {
  soloAprendiz(user);
  const tema = topic.trim();
  await sequelize.transaction(async (transaction) => {
    for (const { skill, level } of skills) {
      const previa = await LearnerSkill.findOne({ where: { userId: user.id, topic: tema, skill: skill.trim() }, transaction });
      if (previa) await previa.update({ level, score: null, source: 'manual', diagnosticId: null }, { transaction });
      else await LearnerSkill.create({ userId: user.id, topic: tema, skill: skill.trim(), level, score: null, source: 'manual' }, { transaction });
    }
  });
  return habilidades(user);
}

export async function borrarHabilidad(user, id) {
  soloAprendiz(user);
  const borradas = await LearnerSkill.destroy({ where: { id, userId: user.id } });
  if (!borradas) throw notFound('Habilidad no encontrada.');
  return { deleted: true };
}

// ---------- Rutas ----------

// Enlace real de cada curso: su ficha publicada del catálogo y si la persona ya está matriculada.
async function enlacesDeCursos(user, rutas) {
  const ids = [...new Set(rutas.flatMap((ruta) => (ruta.steps ?? []).map((paso) => paso.courseId).filter(Boolean)).map(Number))];
  if (!ids.length) return new Map();
  const fichas = await CatalogListing.findAll({ where: { courseId: ids, status: 'published' }, attributes: ['id', 'courseId'] });
  const matriculas = await Enrollment.findAll({ where: { courseId: ids, studentId: user.id, status: 'active' }, attributes: ['courseId'] });
  const inscrito = new Set(matriculas.map((fila) => Number(fila.courseId)));
  return new Map(ids.map((id) => [id, { listingId: fichas.find((ficha) => Number(ficha.courseId) === id)?.id ?? null, enrolled: inscrito.has(id) }]));
}

const pasoDto = (paso, enlaces = new Map()) => ({
  id: paso.id, position: paso.position, kind: paso.kind, title: paso.title, detail: paso.detail, minutes: paso.minutes,
  aiGenerated: Boolean(paso.aiGenerated), status: paso.status, completedAt: paso.completedAt,
  course: paso.course ? { id: paso.course.id, title: paso.course.title, ...(enlaces.get(Number(paso.course.id)) ?? { listingId: null, enrolled: false }) } : null,
});

function rutaDto(ruta, enlaces = new Map(), pasos = ruta.steps ?? []) {
  const ordenados = [...pasos].sort((a, b) => a.position - b.position);
  const contables = ordenados.filter((paso) => paso.status !== 'skipped');
  const hechos = contables.filter((paso) => paso.status === 'done').length;
  return {
    id: ruta.id, title: ruta.title, topic: ruta.topic, status: ruta.status, generatedBy: ruta.generatedBy, weeklyMinutes: ruta.weeklyMinutes,
    createdAt: ruta.createdAt, updatedAt: ruta.updatedAt,
    progress: { done: hechos, total: contables.length, percent: contables.length ? Math.round((hechos / contables.length) * 100) : 0 },
    steps: ordenados.map((paso) => pasoDto(paso, enlaces)),
  };
}

const conPasos = { include: [{ model: LearningRouteStep, as: 'steps', include: [{ model: Course, as: 'course', attributes: ['id', 'title'] }] }] };

async function rutaPropia(user, id, transaction) {
  const ruta = await LearningRoute.findOne({ where: { id, userId: user.id }, ...conPasos, transaction });
  if (!ruta) throw notFound('Ruta no encontrada.');
  return ruta;
}

export async function listarRutas(user) {
  soloAprendiz(user);
  const rutas = await LearningRoute.findAll({ where: { userId: user.id }, ...conPasos, order: [['status', 'ASC'], ['updatedAt', 'DESC']] });
  const enlaces = await enlacesDeCursos(user, rutas);
  return rutas.map((ruta) => rutaDto(ruta, enlaces));
}

export async function verRuta(user, id) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  return rutaDto(ruta, await enlacesDeCursos(user, [ruta]));
}

async function comprobarCupo(user) {
  const activas = await LearningRoute.count({ where: { userId: user.id, status: 'active' } });
  if (activas >= MAX_RUTAS_ACTIVAS) throw conflict('ROUTE_LIMIT', `Puedes tener hasta ${MAX_RUTAS_ACTIVAS} rutas activas. Archiva una para crear otra.`);
}

// Ruta propuesta por la IA a partir de las habilidades, el perfil y cursos reales del catálogo.
export async function generarRuta(user, { topic }) {
  soloAprendiz(user);
  await comprobarCupo(user);
  const generado = await runAgent(user, 'learner_roadmap', { topic }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, route: null };
  const perfilActual = await LearnerProfile.findByPk(user.id);
  const id = await sequelize.transaction(async (transaction) => {
    const ruta = await LearningRoute.create({
      userId: user.id, title: generado.result.title, topic: topic.trim(), status: 'active', generatedBy: 'ai',
      weeklyMinutes: perfilActual?.weeklyMinutes ?? null, promptVersion: `run:${generado.runId}`,
    }, { transaction });
    await LearningRouteStep.bulkCreate(generado.result.steps.map((paso, indice) => ({
      routeId: ruta.id, position: indice + 1, ...paso, aiGenerated: paso.kind !== 'course',
    })), { transaction });
    await recordAudit({ actor: user, action: 'learning_route.generated', resourceType: 'learning_route', resourceId: ruta.id, metadata: { steps: generado.result.steps.length }, transaction });
    return ruta.id;
  });
  return { status: 'completed', route: await verRuta(user, id) };
}

// Ruta armada a mano: empieza vacía y la persona agrega sus pasos.
export async function crearRuta(user, { title, topic }) {
  soloAprendiz(user);
  await comprobarCupo(user);
  const perfilActual = await LearnerProfile.findByPk(user.id);
  const ruta = await LearningRoute.create({ userId: user.id, title: title.trim(), topic: topic.trim(), status: 'active', generatedBy: 'manual', weeklyMinutes: perfilActual?.weeklyMinutes ?? null });
  return verRuta(user, ruta.id);
}

export async function actualizarRuta(user, id, { title, status }) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  if (status === 'active' && ruta.status !== 'active') await comprobarCupo(user);
  await ruta.update({ ...(title !== undefined ? { title: title.trim() } : {}), ...(status !== undefined ? { status } : {}) });
  return verRuta(user, id);
}

export async function borrarRuta(user, id) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  await sequelize.transaction(async (transaction) => {
    await LearningRouteStep.destroy({ where: { routeId: ruta.id }, transaction });
    await ruta.destroy({ transaction });
  });
  return { deleted: true };
}

// Adaptar según el avance: se conservan los pasos hechos, saltados y los escritos a mano; los pendientes de la IA se reemplazan.
export async function adaptarRuta(user, id) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  if (ruta.status !== 'active') throw conflict('ROUTE_ARCHIVED', 'Reactiva la ruta antes de adaptarla.');
  const generado = await runAgent(user, 'learner_roadmap', { topic: ruta.topic, routeId: ruta.id }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, route: await verRuta(user, id) };
  await sequelize.transaction(async (transaction) => {
    const reemplazables = ruta.steps.filter((paso) => paso.status === 'pending' && (paso.aiGenerated || paso.kind === 'course'));
    await LearningRouteStep.destroy({ where: { id: reemplazables.map((paso) => paso.id) }, transaction });
    const quedan = ruta.steps.filter((paso) => !reemplazables.includes(paso)).sort((a, b) => a.position - b.position);
    for (const [indice, paso] of quedan.entries()) await paso.update({ position: indice + 1 }, { transaction });
    const disponibles = Math.max(0, MAX_PASOS - quedan.length);
    await LearningRouteStep.bulkCreate(generado.result.steps.slice(0, disponibles).map((paso, indice) => ({
      routeId: ruta.id, position: quedan.length + indice + 1, ...paso, aiGenerated: paso.kind !== 'course',
    })), { transaction });
    await ruta.update({ promptVersion: `run:${generado.runId}` }, { transaction });
    await recordAudit({ actor: user, action: 'learning_route.adapted', resourceType: 'learning_route', resourceId: ruta.id, metadata: { replaced: reemplazables.length }, transaction });
  });
  return { status: 'completed', route: await verRuta(user, id) };
}

export async function agregarPaso(user, id, datos) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  if (ruta.steps.length >= MAX_PASOS) throw conflict('STEP_LIMIT', `Una ruta puede tener hasta ${MAX_PASOS} pasos.`);
  const posicion = Math.max(0, ...ruta.steps.map((paso) => paso.position)) + 1;
  await LearningRouteStep.create({ routeId: ruta.id, position: posicion, kind: datos.kind ?? 'custom', title: datos.title.trim(), detail: datos.detail?.trim() || null, minutes: datos.minutes ?? null, aiGenerated: false });
  return verRuta(user, id);
}

// Editar un paso: texto, minutos o estado. Un paso que la persona reescribe deja de contarse como de la IA.
export async function actualizarPaso(user, id, stepId, datos) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  const paso = ruta.steps.find((fila) => Number(fila.id) === Number(stepId));
  if (!paso) throw notFound('Paso no encontrado.');
  const cambios = {};
  if (datos.title !== undefined) cambios.title = datos.title.trim();
  if (datos.detail !== undefined) cambios.detail = datos.detail?.trim() || null;
  if (datos.minutes !== undefined) cambios.minutes = datos.minutes;
  if ((datos.title !== undefined && datos.title.trim() !== paso.title) || (datos.detail !== undefined && (datos.detail?.trim() || null) !== paso.detail)) cambios.aiGenerated = false;
  if (datos.status !== undefined) {
    cambios.status = datos.status;
    cambios.completedAt = datos.status === 'done' ? clock.now() : null;
  }
  await paso.update(cambios);
  return verRuta(user, id);
}

export async function borrarPaso(user, id, stepId) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  const paso = ruta.steps.find((fila) => Number(fila.id) === Number(stepId));
  if (!paso) throw notFound('Paso no encontrado.');
  await paso.destroy();
  return verRuta(user, id);
}

// Reordenar: llega la lista completa de ids en el orden nuevo.
export async function ordenarPasos(user, id, orden) {
  soloAprendiz(user);
  const ruta = await rutaPropia(user, id);
  const ids = ruta.steps.map((paso) => Number(paso.id));
  if (orden.length !== ids.length || new Set(orden).size !== ids.length || !orden.every((stepId) => ids.includes(Number(stepId)))) {
    throw invalid('El orden debe incluir todos los pasos de la ruta una sola vez.');
  }
  await sequelize.transaction(async (transaction) => {
    for (const [indice, stepId] of orden.entries()) {
      await LearningRouteStep.update({ position: indice + 1 }, { where: { id: stepId, routeId: ruta.id }, transaction });
    }
  });
  return verRuta(user, id);
}
