import { LearnerProfile, LearnerProject, LearningRoute, LearningRouteStep, sequelize } from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { runAgent } from './agents/agentRunner.js';
import { recordAudit } from './auditService.js';

// Fase 5b (48): proyectos prácticos del aprendiz. La IA propone título, descripción e hitos; la persona edita,
// marca su avance y, si quiere, lo suma como paso de una de sus rutas. Todo es privado.
export const MAX_PROYECTOS = 30;
export const MAX_HITOS = 15;
const json = (texto, defecto = null) => { try { return texto ? JSON.parse(texto) : defecto; } catch { return defecto; } };

function soloAprendiz(user) {
  if (user.role !== 'learner') throw forbidden('Esta sección es para aprendices.');
}

const proyectoDto = (fila) => {
  const hitos = json(fila.milestonesJson, []);
  const hechos = hitos.filter((hito) => hito.done).length;
  return {
    id: fila.id, topic: fila.topic, title: fila.title, level: fila.level, brief: fila.brief, deliverable: fila.deliverable,
    status: fila.status, aiGenerated: Boolean(fila.aiGenerated), routeId: fila.routeId, milestones: hitos,
    progress: { done: hechos, total: hitos.length, percent: hitos.length ? Math.round((hechos / hitos.length) * 100) : 0 },
    createdAt: fila.createdAt, updatedAt: fila.updatedAt,
  };
};

async function proyectoPropio(user, id) {
  soloAprendiz(user);
  const fila = await LearnerProject.findOne({ where: { id, userId: user.id } });
  if (!fila) throw notFound('Proyecto no encontrado.');
  return fila;
}

async function comprobarCupo(user) {
  if (await LearnerProject.count({ where: { userId: user.id } }) >= MAX_PROYECTOS) {
    throw conflict('PROJECT_LIMIT', `Ya tienes ${MAX_PROYECTOS} proyectos. Borra o archiva los que ya no uses.`);
  }
}

const hitosLimpios = (hitos) => hitos.slice(0, MAX_HITOS).map((hito) => ({ title: hito.title.trim(), detail: hito.detail?.trim() || null, done: Boolean(hito.done) }));

export async function listar(user) {
  soloAprendiz(user);
  const filas = await LearnerProject.findAll({ where: { userId: user.id }, order: [['status', 'ASC'], ['updatedAt', 'DESC']] });
  return filas.map(proyectoDto);
}

export async function ver(user, id) {
  return proyectoDto(await proyectoPropio(user, id));
}

export async function generar(user, { topic, idea }) {
  soloAprendiz(user);
  await comprobarCupo(user);
  const generado = await runAgent(user, 'project_generator', { topic, idea }, { workflow: true });
  if (generado.status !== 'completed') return { status: 'no_evidence', message: generado.message, project: null };
  const perfil = await LearnerProfile.findByPk(user.id);
  const fila = await LearnerProject.create({
    userId: user.id, topic: topic.trim(), title: generado.result.title, level: perfil?.level ?? null, brief: generado.result.brief,
    deliverable: generado.result.deliverable, milestonesJson: JSON.stringify(hitosLimpios(generado.result.milestones)), aiGenerated: true,
  });
  await recordAudit({ actor: user, action: 'learner_project.generated', resourceType: 'learner_project', resourceId: fila.id, metadata: { runId: generado.runId } });
  return { status: 'completed', project: proyectoDto(fila) };
}

export async function crear(user, { topic, title, brief, deliverable, milestones }) {
  soloAprendiz(user);
  await comprobarCupo(user);
  const fila = await LearnerProject.create({
    userId: user.id, topic: topic.trim(), title: title.trim(), brief: brief.trim(), deliverable: deliverable?.trim() || null,
    milestonesJson: JSON.stringify(hitosLimpios(milestones ?? [])),
  });
  return proyectoDto(fila);
}

export async function actualizar(user, id, datos) {
  const fila = await proyectoPropio(user, id);
  const cambios = {};
  for (const campo of ['title', 'brief', 'topic']) if (datos[campo] !== undefined) cambios[campo] = datos[campo].trim();
  if (datos.deliverable !== undefined) cambios.deliverable = datos.deliverable?.trim() || null;
  if (datos.status !== undefined) cambios.status = datos.status;
  if (datos.milestones !== undefined) cambios.milestonesJson = JSON.stringify(hitosLimpios(datos.milestones));
  // Con todos los hitos hechos, el proyecto se marca terminado; si se desmarca alguno, vuelve a activo.
  const hitos = cambios.milestonesJson ? json(cambios.milestonesJson, []) : json(fila.milestonesJson, []);
  if (datos.status === undefined && fila.status !== 'archived' && hitos.length) cambios.status = hitos.every((hito) => hito.done) ? 'completed' : 'active';
  await fila.update(cambios);
  return proyectoDto(fila);
}

// Marca o desmarca un hito por su posición, sin reenviar el proyecto completo.
export async function marcarHito(user, id, indice, hecho) {
  const fila = await proyectoPropio(user, id);
  const hitos = json(fila.milestonesJson, []);
  if (!Number.isInteger(indice) || indice < 0 || indice >= hitos.length) throw invalid('Ese hito no existe.');
  hitos[indice] = { ...hitos[indice], done: Boolean(hecho) };
  return actualizar(user, id, { milestones: hitos });
}

export async function borrar(user, id) {
  const fila = await proyectoPropio(user, id);
  await fila.destroy();
}

// Suma el proyecto como paso de una ruta activa de la persona (marcado como propio, no como sugerencia de la IA).
export async function agregarARuta(user, id, routeId) {
  const fila = await proyectoPropio(user, id);
  const ruta = await LearningRoute.findOne({ where: { id: routeId, userId: user.id } });
  if (!ruta) throw notFound('Ruta no encontrada.');
  if (ruta.status !== 'active') throw conflict('ROUTE_NOT_ACTIVE', 'Solo se agregan pasos a una ruta activa.');
  await sequelize.transaction(async (transaction) => {
    const pasos = await LearningRouteStep.count({ where: { routeId: ruta.id }, transaction });
    if (pasos >= 30) throw conflict('ROUTE_FULL', 'La ruta ya tiene 30 pasos.');
    await LearningRouteStep.create({
      routeId: ruta.id, position: pasos + 1, kind: 'project', title: `Proyecto: ${fila.title}`.slice(0, 200),
      detail: (fila.deliverable ? `Entrega: ${fila.deliverable}` : fila.brief).slice(0, 800), aiGenerated: false, status: 'pending',
    }, { transaction });
    await fila.update({ routeId: ruta.id }, { transaction });
  });
  return proyectoDto(fila);
}
