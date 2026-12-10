import { Op } from 'sequelize';
import {
  Assessment, Assignment, Lesson, LessonPlan, Question, QuestionOption, Rubric, Topic, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { normalizarRubrica, puntajeMaximo } from '../utils/rubricas.js';
import { runAgent } from './agents/agentRunner.js';
import { ajustarTiempos } from './agents/teachingAgents.js';
import { assertTopicInCourse, assessmentDto, loadAssessment } from './assessmentService.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';

// Fase 5b: herramientas de IA del docente. Todo lo que propone la IA queda en borrador y lo revisa una persona:
// el examen no se publica sin confirmar la revisión, el plan es editable y la rúbrica se aprueba a mano.
const json = (texto, defecto = null) => { try { return texto ? JSON.parse(texto) : defecto; } catch { return defecto; } };
export const MAX_PLANES_POR_CURSO = 200;

// ---------- 39: examen borrador ----------

export async function generarExamen(user, courseId, { topicId, focus, count, title, passingScore }) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  await assertTopicInCourse(topicId, course.id);
  const generado = await runAgent(user, 'exam_generator', { courseId: course.id, topicId, focus, count }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, assessment: null };
  const preguntas = generado.result.questions;
  const examen = await sequelize.transaction(async (transaction) => {
    const creado = await Assessment.create({
      courseId: course.id, topicId, title: (title?.trim() || `Borrador: ${focus.trim()}`).slice(0, 180),
      passingScore: passingScore ?? 60, aiGenerated: true, status: 'draft',
    }, { transaction });
    for (const [indice, pregunta] of preguntas.entries()) {
      const fila = await Question.create({
        assessmentId: creado.id, topicId, stem: pregunta.prompt, explanation: pregunta.explanation || null, points: 1, position: indice + 1,
        citationsJson: JSON.stringify(pregunta.citations),
      }, { transaction });
      await QuestionOption.bulkCreate(pregunta.options.map((opcion, posicion) => ({
        questionId: fila.id, body: opcion, isCorrect: posicion === pregunta.correctIndex, position: posicion + 1,
      })), { transaction });
    }
    await recordAudit({ actor: user, action: 'assessment.ai_generated', resourceType: 'assessment', resourceId: creado.id, metadata: { questions: preguntas.length, runId: generado.runId }, transaction });
    return creado;
  });
  return { status: 'completed', assessment: { ...assessmentDto(examen), aiGenerated: true, aiReviewedAt: null, questionCount: preguntas.length } };
}

// El docente confirma que revisó cada pregunta; solo entonces se puede publicar.
export async function marcarExamenRevisado(user, assessmentId) {
  const { assessment } = await loadAssessment(user, assessmentId, { write: true });
  if (!assessment.aiGenerated) throw invalid('Esta evaluación no la propuso la IA: no necesita confirmar la revisión.');
  if (assessment.status !== 'draft') throw conflict('ASSESSMENT_LOCKED', 'La evaluación ya no está en borrador.');
  if (!await Question.count({ where: { assessmentId: assessment.id } })) throw invalid('El examen no tiene preguntas.');
  await assessment.update({ aiReviewedAt: clock.now(), aiReviewedBy: user.id });
  await recordAudit({ actor: user, action: 'assessment.ai_reviewed', resourceType: 'assessment', resourceId: assessment.id });
  return { ...assessmentDto(assessment), aiGenerated: true, aiReviewedAt: assessment.aiReviewedAt };
}

// ---------- 40: planes de clase ----------

const FASES = ['inicio', 'desarrollo', 'cierre'];
const planDto = (fila) => ({
  id: fila.id, courseId: fila.courseId, topicId: fila.topicId, topicTitle: fila.topic?.title ?? null, title: fila.title, minutes: fila.minutes,
  status: fila.status, aiGenerated: Boolean(fila.aiGenerated), lessonId: fila.lessonId, plan: json(fila.planJson, {}),
  createdAt: fila.createdAt, updatedAt: fila.updatedAt,
});

async function planPropio(user, id, { escribir = true } = {}) {
  const fila = await LessonPlan.findByPk(id, { include: [{ model: Topic, as: 'topic', attributes: ['id', 'title'] }] });
  if (!fila) throw notFound('Plan no encontrado.');
  await getCourseAccess(user, fila.courseId, { write: escribir });
  return fila;
}

async function comprobarCupoPlanes(courseId) {
  if (await LessonPlan.count({ where: { courseId } }) >= MAX_PLANES_POR_CURSO) {
    throw conflict('PLAN_LIMIT', `El curso ya tiene ${MAX_PLANES_POR_CURSO} planes. Borra los que ya no uses.`);
  }
}

export async function listarPlanes(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const filas = await LessonPlan.findAll({ where: { courseId: course.id }, include: [{ model: Topic, as: 'topic', attributes: ['id', 'title'] }], order: [['updatedAt', 'DESC']] });
  return filas.map(planDto);
}

export async function verPlan(user, id) {
  return planDto(await planPropio(user, id));
}

export async function generarPlan(user, courseId, datos) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (datos.topicId) await assertTopicInCourse(datos.topicId, course.id);
  await comprobarCupoPlanes(course.id);
  const generado = await runAgent(user, 'lesson_planner', { ...datos, courseId: course.id }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, plan: null };
  const { title, minutes, ...plan } = generado.result;
  const fila = await LessonPlan.create({
    courseId: course.id, topicId: datos.topicId ?? null, authorId: user.id, title, minutes, planJson: JSON.stringify(plan), aiGenerated: true,
  });
  await recordAudit({ actor: user, action: 'lesson_plan.generated', resourceType: 'lesson_plan', resourceId: fila.id, metadata: { runId: generado.runId } });
  return { status: 'completed', plan: await verPlan(user, fila.id) };
}

// El plan que guarda el docente se valida igual que el de la IA: fases conocidas y tiempos que suman la duración.
function planLimpio(plan, minutos) {
  const sequence = plan.sequence.map((paso) => ({ phase: FASES.includes(paso.phase) ? paso.phase : 'desarrollo', minutes: paso.minutes, activity: paso.activity.trim(), purpose: paso.purpose?.trim() || null }));
  const suma = sequence.reduce((total, paso) => total + paso.minutes, 0);
  if (suma !== minutos) throw invalid(`Los tiempos de la secuencia suman ${suma} minutos y la clase dura ${minutos}. Ajústalos para que coincidan.`);
  return {
    objectives: plan.objectives.map((objetivo) => objetivo.trim()).filter(Boolean), sequence,
    resources: plan.resources ?? [], check: plan.check.trim(), differentiation: plan.differentiation?.trim() || null,
  };
}

export async function crearPlan(user, courseId, { title, topicId, minutes, plan }) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (topicId) await assertTopicInCourse(topicId, course.id);
  await comprobarCupoPlanes(course.id);
  const base = plan ?? { objectives: [], sequence: [{ phase: 'desarrollo', minutes, activity: 'Actividad principal' }], check: 'Pregunta de cierre', resources: [] };
  const fila = await LessonPlan.create({ courseId: course.id, topicId: topicId ?? null, authorId: user.id, title: title.trim(), minutes, planJson: JSON.stringify(planLimpio(base, minutes)) });
  return verPlan(user, fila.id);
}

export async function actualizarPlan(user, id, { title, topicId, minutes, plan, status }) {
  const fila = await planPropio(user, id);
  if (topicId) await assertTopicInCourse(topicId, fila.courseId);
  const duracion = minutes ?? fila.minutes;
  const actual = json(fila.planJson, {});
  // Los recursos solo se conservan si siguen siendo del curso (no se aceptan nuevos desde el cliente).
  const recursos = actual.resources ?? [];
  const nuevo = plan ? { ...planLimpio({ ...plan, resources: recursos }, duracion) } : (minutes && minutes !== fila.minutes ? { ...actual, sequence: ajustarTiempos(actual.sequence, duracion) } : actual);
  await fila.update({
    ...(title !== undefined ? { title: title.trim() } : {}), ...(topicId !== undefined ? { topicId: topicId || null } : {}),
    minutes: duracion, planJson: JSON.stringify(nuevo), ...(status ? { status } : {}),
  });
  return verPlan(user, fila.id);
}

export async function borrarPlan(user, id) {
  const fila = await planPropio(user, id);
  await fila.destroy();
}

// Convierte el plan en una lección en borrador del tema elegido. La lección queda para que el docente la complete y publique.
export function planComoMarkdown(fila, plan) {
  const nombres = { inicio: 'Inicio', desarrollo: 'Desarrollo', cierre: 'Cierre' };
  return [
    `## Objetivos\n\n${plan.objectives.map((objetivo) => `- ${objetivo}`).join('\n')}`,
    `## Secuencia (${fila.minutes} minutos)\n\n${plan.sequence.map((paso) => `- **${nombres[paso.phase] ?? paso.phase} · ${paso.minutes} min:** ${paso.activity}${paso.purpose ? ` _(${paso.purpose})_` : ''}`).join('\n')}`,
    plan.resources?.length ? `## Recursos del curso\n\n${plan.resources.map((recurso) => `- ${recurso.title}`).join('\n')}` : null,
    `## Cómo comprobar lo aprendido\n\n${plan.check}`,
    plan.differentiation ? `## Apoyos\n\n${plan.differentiation}` : null,
  ].filter(Boolean).join('\n\n');
}

export async function crearLeccionDesdePlan(user, id, { topicId }) {
  const fila = await planPropio(user, id);
  const tema = topicId ?? fila.topicId;
  if (!tema) throw invalid('Elige el tema donde va la lección.');
  await assertTopicInCourse(tema, fila.courseId);
  if (fila.lessonId && await Lesson.findByPk(fila.lessonId)) throw conflict('LESSON_EXISTS', 'Este plan ya tiene una lección creada. Ábrela para editarla.');
  const leccion = await sequelize.transaction(async (transaction) => {
    const posicion = ((await Lesson.max('position', { where: { topicId: tema }, transaction })) || 0) + 1;
    const creada = await Lesson.create({
      courseId: fila.courseId, topicId: tema, title: fila.title, bodyMd: planComoMarkdown(fila, json(fila.planJson, {})), status: 'draft', position: posicion,
    }, { transaction });
    await fila.update({ lessonId: creada.id, status: 'ready' }, { transaction });
    await recordAudit({ actor: user, action: 'lesson_plan.lesson_created', resourceType: 'lesson', resourceId: creada.id, metadata: { planId: fila.id }, transaction });
    return creada;
  });
  return { lessonId: leccion.id, topicId: tema, plan: await verPlan(user, fila.id) };
}

// ---------- 42: rúbricas ----------

const rubricaDto = (fila, { gestion }) => ({
  assignmentId: fila.assignmentId, criteria: json(fila.criteriaJson, []), maxPoints: puntajeMaximo(json(fila.criteriaJson, [])),
  ...(gestion ? { status: fila.status, aiGenerated: Boolean(fila.aiGenerated), approvedAt: fila.approvedAt, updatedAt: fila.updatedAt } : {}),
});

async function tareaConAcceso(user, assignmentId, { escribir }) {
  const tarea = await Assignment.findByPk(assignmentId);
  if (!tarea) throw notFound('Tarea no encontrada.');
  const acceso = await getCourseAccess(user, tarea.courseId, { write: escribir });
  if (!acceso.canEdit && tarea.status !== 'published') throw notFound('Tarea no encontrada.');
  return { tarea, ...acceso };
}

// El personal ve la rúbrica en cualquier estado; quien cursa, solo la aprobada de una tarea publicada.
export async function verRubrica(user, assignmentId) {
  const { tarea, canEdit } = await tareaConAcceso(user, assignmentId, { escribir: false });
  const fila = await Rubric.findOne({ where: { assignmentId: tarea.id } });
  if (canEdit) return { assignmentMaxPoints: tarea.maxPoints, rubric: fila ? rubricaDto(fila, { gestion: true }) : null };
  if (!esAlumno(user)) throw forbidden('No puedes ver esta rúbrica.');
  return { assignmentMaxPoints: tarea.maxPoints, rubric: fila?.status === 'approved' ? rubricaDto(fila, { gestion: false }) : null };
}

// La IA solo propone: la rúbrica se guarda cuando el docente la revisa y la envía.
export async function proponerRubrica(user, assignmentId) {
  const { tarea } = await tareaConAcceso(user, assignmentId, { escribir: true });
  const generado = await runAgent(user, 'rubric_generator', { assignmentId: tarea.id }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, criteria: null };
  return { status: 'completed', criteria: generado.result.criteria, maxPoints: tarea.maxPoints };
}

export async function guardarRubrica(user, assignmentId, { criteria, aiGenerated = false }) {
  const { tarea } = await tareaConAcceso(user, assignmentId, { escribir: true });
  const { criterios, error } = normalizarRubrica(criteria);
  if (error) throw invalid(error);
  const total = puntajeMaximo(criterios);
  if (total !== tarea.maxPoints) throw invalid(`Los puntajes máximos de los criterios suman ${total} y la tarea vale ${tarea.maxPoints}. Ajústalos para que coincidan.`);
  const existente = await Rubric.findOne({ where: { assignmentId: tarea.id } });
  // Cualquier cambio deja la rúbrica en borrador: se vuelve a aprobar antes de que la vean los estudiantes.
  const campos = { criteriaJson: JSON.stringify(criterios), status: 'draft', aiGenerated: Boolean(aiGenerated), approvedBy: null, approvedAt: null };
  const fila = existente ? await existente.update(campos) : await Rubric.create({ assignmentId: tarea.id, createdBy: user.id, ...campos });
  await recordAudit({ actor: user, action: 'rubric.saved', resourceType: 'assignment', resourceId: tarea.id, metadata: { criteria: criterios.length, aiGenerated: Boolean(aiGenerated) } });
  return rubricaDto(fila, { gestion: true });
}

export async function aprobarRubrica(user, assignmentId) {
  const { tarea } = await tareaConAcceso(user, assignmentId, { escribir: true });
  const fila = await Rubric.findOne({ where: { assignmentId: tarea.id } });
  if (!fila) throw notFound('La tarea no tiene rúbrica.');
  if (puntajeMaximo(json(fila.criteriaJson, [])) !== tarea.maxPoints) {
    throw conflict('RUBRIC_MISMATCH', 'El puntaje de la tarea cambió: ajusta la rúbrica antes de aprobarla.');
  }
  await fila.update({ status: 'approved', approvedBy: user.id, approvedAt: clock.now() });
  await recordAudit({ actor: user, action: 'rubric.approved', resourceType: 'assignment', resourceId: tarea.id });
  return rubricaDto(fila, { gestion: true });
}

export async function borrarRubrica(user, assignmentId) {
  const { tarea } = await tareaConAcceso(user, assignmentId, { escribir: true });
  const borradas = await Rubric.destroy({ where: { assignmentId: tarea.id } });
  if (borradas) await recordAudit({ actor: user, action: 'rubric.deleted', resourceType: 'assignment', resourceId: tarea.id });
}

// Tareas del curso con el estado de su rúbrica (para la pantalla del docente).
export async function tareasConRubrica(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const tareas = await Assignment.findAll({ where: { courseId: course.id }, attributes: ['id', 'title', 'status', 'maxPoints'], order: [['id', 'DESC']] });
  const rubricas = await Rubric.findAll({ where: { assignmentId: { [Op.in]: tareas.map((tarea) => tarea.id) } }, attributes: ['assignmentId', 'status'] });
  const porTarea = new Map(rubricas.map((fila) => [Number(fila.assignmentId), fila.status]));
  return tareas.map((tarea) => ({ id: tarea.id, title: tarea.title, status: tarea.status, maxPoints: tarea.maxPoints, rubric: porTarea.get(Number(tarea.id)) ?? null }));
}
