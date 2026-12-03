import {
  Assessment, CourseDiagnostic, DiagnosticOption, DiagnosticQuestion, DiagnosticResponse, Lesson, Module, Question, QuestionOption, Topic, User, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';

// Diagnóstico inicial del curso (Parte J5a, ADR 0018).
// No hay «estilos de aprendizaje» ni etiquetas: conocimientos previos (calificados con código, sin nota),
// preferencias (horas, ritmo, formatos, metas) y necesidades de accesibilidad. El resultado es un plan
// sugerido en lenguaje claro y editable. Las preferencias solo ordenan los formatos: todos siguen disponibles.

export const FORMATOS = ['text', 'video', 'examples', 'summary', 'audio'];
const NOMBRE_FORMATO = { text: 'texto', video: 'video', examples: 'ejemplos', summary: 'resúmenes', audio: 'audio' };
const RITMO = { relaxed: 'tranquilo', steady: 'constante', intensive: 'intensivo' };
// Días de estudio sugeridos por ritmo (1 = lunes … 7 = domingo), para el plan de estudio existente (ADR 0005).
const DIAS_POR_RITMO = { relaxed: [2, 4], steady: [1, 3, 5], intensive: [1, 2, 3, 4, 5] };
const DOMINIO = 80; // % desde el que un módulo se considera dominado
const MINUTOS_POR_LECCION = 30;

const leer = (texto, vacio) => { try { return texto ? JSON.parse(texto) : vacio; } catch { return vacio; } };
const pct = (aciertos, total) => (total ? Math.round((aciertos / total) * 100) : null);

async function modulosDelCurso(courseId) {
  return Module.findAll({
    where: { courseId }, attributes: ['id', 'title', 'position'], order: [['position', 'ASC'], ['id', 'ASC']],
    include: [{ model: Topic, as: 'topics', required: false, attributes: ['id'], include: [{ model: Lesson, as: 'lessons', required: false, attributes: ['id'], where: { status: 'published' } }] }],
  });
}

async function preguntas(courseId, { conClave }) {
  const filas = await DiagnosticQuestion.findAll({
    where: { courseId }, order: [['position', 'ASC'], ['id', 'ASC'], [{ model: DiagnosticOption, as: 'options' }, 'position', 'ASC']],
    include: [{ model: DiagnosticOption, as: 'options' }],
  });
  return filas.map((fila) => ({
    id: fila.id, moduleId: fila.moduleId, stem: fila.stem, fromAssessment: Boolean(fila.sourceQuestionId),
    // La clave nunca sale hacia quien responde.
    options: fila.options.map((opcion) => ({ id: opcion.id, body: opcion.body, ...(conClave ? { isCorrect: opcion.isCorrect } : {}) })),
  }));
}

// ---------- Plan sugerido (determinista, sin IA) ----------

export function construirPlan({ modulos, puntajes, horasSemana, ritmo, formatos }) {
  const conPuntaje = (modulo) => puntajes[modulo.id];
  // Empieza en el primer módulo que no domina (o sin preguntas); si domina todo, en el último para repasar.
  let inicio = modulos.find((modulo) => conPuntaje(modulo) === undefined || conPuntaje(modulo) < DOMINIO) ?? modulos.at(-1) ?? null;
  const dominaTodo = modulos.length > 0 && modulos.every((modulo) => conPuntaje(modulo) !== undefined && conPuntaje(modulo) >= DOMINIO);
  if (dominaTodo) inicio = modulos.at(-1);
  const desde = inicio ? modulos.indexOf(inicio) : 0;
  const lecciones = modulos.slice(desde).reduce((total, modulo) => total + modulo.lecciones, 0);
  const horas = horasSemana || 3;
  const semanas = lecciones ? Math.max(1, Math.ceil((lecciones * MINUTOS_POR_LECCION) / (horas * 60))) : null;
  const dias = DIAS_POR_RITMO[ritmo || 'steady'];
  const pasos = [];
  if (inicio) pasos.push(dominaTodo ? `Ya dominas los temas evaluados: repasa rápido y empieza por «${inicio.title}».` : `Empieza en «${inicio.title}».`);
  pasos.push(`Dedica ${horas} h por semana, con un ritmo ${RITMO[ritmo || 'steady']} (${dias.length} días de estudio).`);
  if (formatos?.length) pasos.push(`Primero ${formatos.slice(0, 2).map((formato) => NOMBRE_FORMATO[formato]).join(' y ')}; los demás formatos siguen disponibles.`);
  if (semanas) pasos.push(`A ese ritmo terminarías en unas ${semanas} semana${semanas === 1 ? '' : 's'}.`);
  return {
    startModuleId: inicio?.id ?? null, startModuleTitle: inicio?.title ?? null, hoursPerWeek: horas, pace: ritmo || 'steady',
    formats: formatos || [], estimatedWeeks: semanas, steps: pasos,
    studyPlan: { minutesPerSession: Math.min(240, Math.max(15, Math.round((horas * 60) / dias.length))), studyDays: dias },
  };
}

// ---------- Docente ----------

async function exigirDocente(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  return course;
}

export async function getConfig(user, courseId) {
  const curso = await exigirDocente(user, courseId);
  const [config, lista, modulos, banco] = await Promise.all([
    CourseDiagnostic.findOne({ where: { courseId: curso.id } }),
    preguntas(curso.id, { conClave: true }),
    Module.findAll({ where: { courseId: curso.id }, attributes: ['id', 'title'], order: [['position', 'ASC'], ['id', 'ASC']] }),
    // Preguntas de las evaluaciones del curso que se pueden copiar al diagnóstico.
    Question.findAll({
      attributes: ['id', 'stem'], order: [['id', 'ASC']], limit: 200,
      include: [{ model: Assessment, as: 'assessment', required: true, where: { courseId: curso.id }, attributes: ['id', 'title'] }],
    }),
  ]);
  return {
    enabled: config?.enabled ?? false, intro: config?.intro ?? null, questions: lista,
    modules: modulos.map((modulo) => ({ id: modulo.id, title: modulo.title })),
    bank: banco.map((pregunta) => ({ id: pregunta.id, stem: pregunta.stem.slice(0, 200), assessment: pregunta.assessment.title })),
  };
}

export async function setConfig(user, courseId, { enabled, intro }) {
  const curso = await exigirDocente(user, courseId);
  const [config] = await CourseDiagnostic.findOrCreate({ where: { courseId: curso.id }, defaults: { courseId: curso.id } });
  await config.update({ enabled, intro: intro || null, updatedBy: user.id });
  await recordAudit({ actor: user, action: enabled ? 'diagnostic.enabled' : 'diagnostic.disabled', resourceType: 'course', resourceId: curso.id });
  return { enabled: config.enabled, intro: config.intro };
}

async function exigirModulo(courseId, moduleId) {
  if (!moduleId) return null;
  if (!await Module.findOne({ where: { id: moduleId, courseId }, attributes: ['id'] })) throw invalid('El módulo no es de este curso.');
  return moduleId;
}

export async function addQuestion(user, courseId, { stem, moduleId, options }) {
  const curso = await exigirDocente(user, courseId);
  if (options.filter((opcion) => opcion.isCorrect).length !== 1) throw invalid('Marca exactamente una opción correcta.');
  await exigirModulo(curso.id, moduleId);
  const posicion = (await DiagnosticQuestion.max('position', { where: { courseId: curso.id } })) || 0;
  const pregunta = await sequelize.transaction(async (transaction) => {
    const creada = await DiagnosticQuestion.create({ courseId: curso.id, moduleId: moduleId || null, stem, position: posicion + 1 }, { transaction });
    await DiagnosticOption.bulkCreate(options.map((opcion, indice) => ({ questionId: creada.id, body: opcion.body, isCorrect: opcion.isCorrect, position: indice + 1 })), { transaction });
    return creada;
  });
  return { id: pregunta.id };
}

// Copia una pregunta de una evaluación del mismo curso (la original no cambia).
export async function importQuestion(user, courseId, { questionId, moduleId }) {
  const curso = await exigirDocente(user, courseId);
  const original = await Question.findByPk(questionId, { include: [{ model: Assessment, as: 'assessment', attributes: ['courseId'] }] });
  if (!original || Number(original.assessment?.courseId) !== Number(curso.id)) throw notFound('Pregunta no encontrada en este curso.');
  if (await DiagnosticQuestion.findOne({ where: { courseId: curso.id, sourceQuestionId: original.id } })) throw conflict('ALREADY_IMPORTED', 'Esa pregunta ya está en el diagnóstico.');
  const opciones = await QuestionOption.findAll({ where: { questionId: original.id }, order: [['position', 'ASC'], ['id', 'ASC']] });
  if (opciones.filter((opcion) => opcion.isCorrect).length !== 1) throw invalid('Solo se copian preguntas con una sola opción correcta.');
  let modulo = await exigirModulo(curso.id, moduleId);
  if (!modulo && original.topicId) modulo = (await Topic.findByPk(original.topicId, { attributes: ['moduleId'] }))?.moduleId ?? null;
  const posicion = (await DiagnosticQuestion.max('position', { where: { courseId: curso.id } })) || 0;
  const copia = await sequelize.transaction(async (transaction) => {
    const creada = await DiagnosticQuestion.create({ courseId: curso.id, moduleId: modulo, sourceQuestionId: original.id, stem: original.stem.slice(0, 1000), position: posicion + 1 }, { transaction });
    await DiagnosticOption.bulkCreate(opciones.map((opcion, indice) => ({ questionId: creada.id, body: opcion.body, isCorrect: opcion.isCorrect, position: indice + 1 })), { transaction });
    return creada;
  });
  return { id: copia.id };
}

export async function deleteQuestion(user, questionId) {
  const pregunta = await DiagnosticQuestion.findByPk(questionId);
  if (!pregunta) throw notFound('Pregunta no encontrada.');
  await exigirDocente(user, pregunta.courseId);
  await pregunta.destroy();
}

// Resultados para el docente: agregados y, de cada persona, solo sus conocimientos previos.
export async function results(user, courseId) {
  const curso = await exigirDocente(user, courseId);
  const [respuestas, modulos] = await Promise.all([
    DiagnosticResponse.findAll({ where: { courseId: curso.id }, include: [{ model: User, as: 'user', attributes: ['id', 'displayName'] }], order: [['updatedAt', 'DESC']] }),
    Module.findAll({ where: { courseId: curso.id }, attributes: ['id', 'title'], order: [['position', 'ASC'], ['id', 'ASC']] }),
  ]);
  const completas = respuestas.filter((fila) => !fila.skipped);
  const conteo = (lista) => lista.reduce((mapa, valor) => ({ ...mapa, [valor]: (mapa[valor] || 0) + 1 }), {});
  const porModulo = modulos.map((modulo) => {
    const valores = completas.map((fila) => leer(fila.moduleScoresJson, {})[modulo.id]).filter((valor) => valor !== undefined && valor !== null);
    return { moduleId: modulo.id, title: modulo.title, responses: valores.length, averagePct: valores.length ? Math.round(valores.reduce((a, b) => a + b, 0) / valores.length) : null };
  });
  const horas = completas.map((fila) => fila.hoursPerWeek).filter(Boolean);
  return {
    total: respuestas.length, skipped: respuestas.length - completas.length,
    modules: porModulo,
    // Preferencias solo en agregado; las necesidades de accesibilidad no se muestran por persona.
    formats: conteo(completas.flatMap((fila) => leer(fila.formatsJson, []))),
    pace: conteo(completas.map((fila) => fila.pace).filter(Boolean)),
    averageHours: horas.length ? Math.round((horas.reduce((a, b) => a + b, 0) / horas.length) * 10) / 10 : null,
    accessibilityRequests: completas.filter((fila) => fila.accessibilityNeeds).length,
    people: completas.map((fila) => ({ name: fila.user?.displayName, overallPct: leer(fila.planJson, {}).overallPct ?? null, moduleScores: leer(fila.moduleScoresJson, {}), completedAt: fila.completedAt })),
  };
}

// ---------- Quien cursa ----------

async function exigirAlumno(user, courseId) {
  if (!esAlumno(user)) throw forbidden('El diagnóstico es para quienes cursan.');
  const { course } = await getCourseAccess(user, courseId);
  return course;
}

const respuestaDto = (fila) => (fila ? {
  skipped: fila.skipped, hoursPerWeek: fila.hoursPerWeek, pace: fila.pace, formats: leer(fila.formatsJson, []), goals: fila.goals,
  accessibilityNeeds: fila.accessibilityNeeds, moduleScores: leer(fila.moduleScoresJson, {}), plan: leer(fila.planJson, null), completedAt: fila.completedAt,
} : null);

export async function getForStudent(user, courseId) {
  const curso = await exigirAlumno(user, courseId);
  const config = await CourseDiagnostic.findOne({ where: { courseId: curso.id } });
  const mia = await DiagnosticResponse.findOne({ where: { courseId: curso.id, userId: user.id } });
  const activo = Boolean(config?.enabled);
  return {
    enabled: activo, intro: config?.intro ?? null, questions: activo ? await preguntas(curso.id, { conClave: false }) : [],
    formats: FORMATOS, mine: respuestaDto(mia),
  };
}

export async function submit(user, courseId, datos) {
  const curso = await exigirAlumno(user, courseId);
  const config = await CourseDiagnostic.findOne({ where: { courseId: curso.id } });
  if (!config?.enabled) throw conflict('DIAGNOSTIC_OFF', 'Este curso no tiene diagnóstico activo.');
  const lista = await preguntas(curso.id, { conClave: true });
  const elegidas = new Map((datos.answers || []).map((respuesta) => [Number(respuesta.questionId), Number(respuesta.optionId)]));
  // Calificación determinista por módulo (no afecta la nota del curso).
  const porModulo = {};
  let aciertos = 0;
  let respondidas = 0;
  for (const pregunta of lista) {
    if (!elegidas.has(pregunta.id)) continue;
    const correcta = pregunta.options.find((opcion) => opcion.isCorrect)?.id === elegidas.get(pregunta.id);
    respondidas += 1;
    if (correcta) aciertos += 1;
    if (pregunta.moduleId) {
      porModulo[pregunta.moduleId] ??= { aciertos: 0, total: 0 };
      porModulo[pregunta.moduleId].total += 1;
      if (correcta) porModulo[pregunta.moduleId].aciertos += 1;
    }
  }
  const puntajes = Object.fromEntries(Object.entries(porModulo).map(([modulo, valor]) => [modulo, pct(valor.aciertos, valor.total)]));
  const modulos = (await modulosDelCurso(curso.id)).map((modulo) => ({ id: modulo.id, title: modulo.title, lecciones: modulo.topics.reduce((total, tema) => total + tema.lessons.length, 0) }));
  const plan = { ...construirPlan({ modulos, puntajes, horasSemana: datos.hoursPerWeek, ritmo: datos.pace, formatos: datos.formats }), overallPct: pct(aciertos, respondidas) };
  const campos = {
    skipped: false, answersJson: JSON.stringify(Object.fromEntries(elegidas)), moduleScoresJson: JSON.stringify(puntajes),
    hoursPerWeek: datos.hoursPerWeek ?? null, pace: datos.pace ?? null, formatsJson: JSON.stringify(datos.formats || []),
    goals: datos.goals || null, accessibilityNeeds: datos.accessibilityNeeds || null, planJson: JSON.stringify(plan), completedAt: clock.now(),
  };
  const [fila, creada] = await DiagnosticResponse.findOrCreate({ where: { courseId: curso.id, userId: user.id }, defaults: { courseId: curso.id, userId: user.id, ...campos } });
  if (!creada) await fila.update(campos);
  return respuestaDto(await DiagnosticResponse.findByPk(fila.id));
}

export async function skip(user, courseId) {
  const curso = await exigirAlumno(user, courseId);
  const [fila, creada] = await DiagnosticResponse.findOrCreate({ where: { courseId: curso.id, userId: user.id }, defaults: { courseId: curso.id, userId: user.id, skipped: true } });
  if (!creada && !fila.completedAt) await fila.update({ skipped: true });
  return respuestaDto(fila);
}

// La persona ve, edita (respondiendo de nuevo) y borra su diagnóstico.
export async function deleteMine(user, courseId) {
  const curso = await exigirAlumno(user, courseId);
  await DiagnosticResponse.destroy({ where: { courseId: curso.id, userId: user.id } });
}

// Formatos preferidos de la persona en un curso (para ordenar las versiones adaptadas, J5b).
export async function preferredFormats(userId, courseId) {
  const fila = await DiagnosticResponse.findOne({ where: { courseId, userId, skipped: false }, attributes: ['formatsJson'] });
  return leer(fila?.formatsJson, []);
}
