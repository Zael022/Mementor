import {
  Assessment, AssessmentAttempt, AssessmentExitExemption, AttemptAnswer, AttemptExit, Enrollment, User, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { getCourseAccess } from './accessService.js';
import { calificarIntento, notaFinal } from './assessmentService.js';
import { recordAudit } from './auditService.js';
import { limiteDe, pasoDe, reglasDeSalida, resumenSalidas } from './exitRules.js';
import { enqueueNotification } from './notificationService.js';

// Control de salida de pestaña (Parte H, ADR 0016). Excepción controlada a «no automatizar sanciones»:
// lo activa el docente, el estudiante acepta las reglas antes de empezar, todo queda registrado y el docente lo revierte.
// El navegador solo informa; el servidor decide con su propia hora si una salida cuenta y qué consecuencia tiene.

const BEAT_SEGUNDOS = 15;
const HUECO_SEGUNDOS = 45; // más de 3 latidos perdidos con la pestaña visible

// --- Configuración del docente ---

async function accesoDocente(user, assessmentId, { transaction } = {}) {
  const assessment = assessmentId ? await Assessment.findByPk(assessmentId, { transaction }) : null;
  if (!assessment) throw notFound('Evaluación no encontrada.');
  await getCourseAccess(user, assessment.courseId, { write: true, transaction });
  if (user.role !== 'teacher') throw forbidden('Solo el docente del curso configura y revisa el control de salidas.');
  return assessment;
}

export async function updateExitConfig(user, assessmentId, cambios) {
  return sequelize.transaction(async (transaction) => {
    const assessment = await accesoDocente(user, assessmentId, { transaction });
    await Assessment.findByPk(assessment.id, { lock: transaction.LOCK.UPDATE, transaction });
    const enCurso = await AssessmentAttempt.count({ where: { assessmentId: assessment.id, status: 'in_progress' }, transaction });
    if (enCurso) throw conflict('ATTEMPTS_IN_PROGRESS', 'Hay intentos en curso: espera a que terminen para cambiar el control de salidas.');
    const antes = reglasDeSalida(assessment);
    const valores = {};
    if (cambios.mode !== undefined) valores.exitMode = cambios.mode;
    if (cambios.toleranceSeconds !== undefined) valores.exitToleranceSeconds = cambios.toleranceSeconds;
    if (cambios.scale !== undefined) valores.exitScale = cambios.scale;
    if (cambios.fullscreen !== undefined) valores.exitFullscreen = cambios.fullscreen;
    if (cambios.penaltyCapPct !== undefined) valores.exitPenaltyCapPct = cambios.penaltyCapPct;
    await assessment.update(valores, { transaction });
    await recordAudit({ actor: user, action: 'assessment.exit_config_updated', resourceType: 'assessment', resourceId: assessment.id, metadata: { before: antes, after: reglasDeSalida(assessment) }, transaction });
    return reglasDeSalida(assessment);
  });
}

export async function listExemptions(user, assessmentId) {
  const assessment = await accesoDocente(user, assessmentId);
  const filas = await AssessmentExitExemption.findAll({ where: { assessmentId: assessment.id }, include: [{ model: User, as: 'student', attributes: ['id', 'displayName'] }], order: [['id', 'ASC']] });
  return filas.map((fila) => ({ studentId: fila.studentId, displayName: fila.student?.displayName ?? '', kind: fila.kind, toleranceSeconds: fila.toleranceSeconds, note: fila.note }));
}

export async function setExemption(user, assessmentId, studentId, { kind, toleranceSeconds, note }) {
  const assessment = await accesoDocente(user, assessmentId);
  const matricula = await Enrollment.findOne({ where: { courseId: assessment.courseId, studentId, status: 'active' } });
  if (!matricula) throw invalid('La persona no está matriculada en este curso.');
  if (kind === 'extra_tolerance' && !toleranceSeconds) throw invalid('Indica los segundos de tolerancia.');
  const [fila] = await AssessmentExitExemption.findOrCreate({ where: { assessmentId: assessment.id, studentId }, defaults: { kind, toleranceSeconds, note, createdBy: user.id } });
  await fila.update({ kind, toleranceSeconds: kind === 'extra_tolerance' ? toleranceSeconds : null, note: note || null });
  await recordAudit({ actor: user, action: 'assessment.exit_exemption_set', resourceType: 'assessment', resourceId: assessment.id, metadata: { studentId, kind, toleranceSeconds } });
  return { studentId, kind: fila.kind, toleranceSeconds: fila.toleranceSeconds, note: fila.note };
}

export async function removeExemption(user, assessmentId, studentId) {
  const assessment = await accesoDocente(user, assessmentId);
  await AssessmentExitExemption.destroy({ where: { assessmentId: assessment.id, studentId } });
  await recordAudit({ actor: user, action: 'assessment.exit_exemption_removed', resourceType: 'assessment', resourceId: assessment.id, metadata: { studentId } });
  return { removed: true };
}

// --- Durante el intento (estudiante) ---

async function intentoPropio(user, attemptId, transaction) {
  const attempt = attemptId ? await AssessmentAttempt.findOne({ where: { id: attemptId, studentId: user.id }, lock: transaction.LOCK.UPDATE, transaction }) : null;
  // Un estudiante no puede informar eventos de un intento ajeno: se responde como si no existiera.
  if (!attempt) throw notFound('Intento no encontrado.');
  const assessment = await Assessment.findByPk(attempt.assessmentId, { transaction });
  return { attempt, assessment };
}

// Respuestas parciales guardadas en el servidor: así una finalización entrega lo respondido.
function limpiarBorrador(answers) {
  if (!Array.isArray(answers)) return null;
  const vistas = new Set();
  return answers.filter((item) => Number.isInteger(item?.questionId) && Number.isInteger(item?.selectedOptionId) && !vistas.has(item.questionId) && vistas.add(item.questionId))
    .slice(0, 500).map(({ questionId, selectedOptionId }) => ({ questionId, selectedOptionId }));
}

async function contadas(attemptId, transaction) {
  return AttemptExit.findAll({ where: { attemptId, counted: true, voidedAt: null }, transaction });
}

async function penalizacionTotal(attempt, assessment, transaction) {
  const filas = await contadas(attempt.id, transaction);
  const suma = filas.reduce((total, fila) => total + Number(fila.penaltyPct), 0);
  return Math.min(assessment.exitPenaltyCapPct, suma);
}

async function estadoDe(attempt, assessment, transaction) {
  const filas = await contadas(attempt.id, transaction);
  return {
    attemptId: attempt.id,
    status: attempt.status,
    exitsCounted: filas.length,
    limit: limiteDe(assessment),
    penaltyPct: Number(attempt.penaltyPct),
    finishedByExits: attempt.finishedByExits,
    reopenedUntil: attempt.reopenedUntil,
  };
}

// Entrega con lo respondido (por salidas o porque venció el tiempo de reapertura).
async function finalizar({ attempt, assessment, user, transaction, porSalidas }) {
  // Solo se califica lo que sigue perteneciendo a la evaluación (por si cambió una pregunta).
  const respuestas = attempt.draftAnswers ?? [];
  const resultado = await calificarIntento({ attempt, assessment, answers: respuestas, actor: user, transaction, finishedByExits: porSalidas }).catch(async (error) => {
    if (error.status !== 422) throw error;
    return calificarIntento({ attempt, assessment, answers: [], actor: user, transaction, finishedByExits: porSalidas });
  });
  if (porSalidas) {
    await enqueueNotification({
      courseId: assessment.courseId, category: 'grades', event: 'attempt.finished_by_exits', itemType: 'attempt', itemId: attempt.id,
      title: assessment.title, linkPath: `/estudiante/resultados/${attempt.id}`, recipients: [attempt.studentId], transaction,
    });
  }
  return resultado;
}

function vencido(attempt) {
  return attempt.reopenedUntil && clock.now() > new Date(attempt.reopenedUntil);
}

// Registra una salida y aplica la escala. Idempotente por `eventId`: un evento repetido no penaliza dos veces.
async function registrarSalida({ attempt, assessment, user, transaction, eventId, kind, durationSeconds }) {
  const repetida = await AttemptExit.findOne({ where: { attemptId: attempt.id, clientEventId: eventId }, transaction });
  if (repetida) return { exit: repetida, repeated: true };
  const excepcion = await AssessmentExitExemption.findOne({ where: { assessmentId: assessment.id, studentId: attempt.studentId }, transaction });
  const tolerancia = excepcion?.kind === 'extra_tolerance' ? excepcion.toleranceSeconds : assessment.exitToleranceSeconds;
  let motivo = null;
  if (kind === 'offline') motivo = 'offline';
  else if (excepcion?.kind === 'exempt') motivo = 'exempt';
  else if (durationSeconds < tolerancia) motivo = 'tolerance';
  let consecuencia = { consequence: 'none', pct: 0 };
  if (!motivo) consecuencia = pasoDe(assessment, (await contadas(attempt.id, transaction)).length + 1);
  const ahora = clock.now();
  const exit = await AttemptExit.create({
    attemptId: attempt.id, clientEventId: eventId, kind, durationSeconds,
    startedAt: new Date(ahora.getTime() - durationSeconds * 1000),
    counted: !motivo, notCountedReason: motivo, consequence: consecuencia.consequence, penaltyPct: consecuencia.pct,
  }, { transaction });
  await attempt.update({ penaltyPct: await penalizacionTotal(attempt, assessment, transaction), lastBeatAt: ahora }, { transaction });
  let resultado = null;
  if (consecuencia.consequence === 'finish') resultado = await finalizar({ attempt, assessment, user, transaction, porSalidas: true });
  return { exit, repeated: false, resultado };
}

const MENSAJES = {
  none: 'Se registró una salida de la pestaña.',
  warning: 'Advertencia: saliste de la pestaña del examen. La próxima vez puede haber una penalización.',
  penalty: (pct) => `Saliste de la pestaña del examen: se descuenta el ${pct} % de tu nota.`,
  finish: 'Llegaste al límite de salidas: el examen se finalizó y se entregó con lo que respondiste.',
};

function respuestaSalida(exit, estado) {
  if (!exit) return { ...estado, counted: false };
  const mensaje = !exit.counted ? null : exit.consequence === 'penalty' ? MENSAJES.penalty(Number(exit.penaltyPct)) : MENSAJES[exit.consequence];
  return { ...estado, counted: exit.counted, consequence: exit.consequence, stepPenaltyPct: Number(exit.penaltyPct), notCountedReason: exit.notCountedReason, message: mensaje };
}

// El navegador informa una salida al volver (o la pérdida de conexión). Con el modo apagado no pasa nada.
export async function reportExit(user, attemptId, { eventId, kind, durationMs, answers }) {
  return sequelize.transaction(async (transaction) => {
    const { attempt, assessment } = await intentoPropio(user, attemptId, transaction);
    if (attempt.status !== 'in_progress') return { ...(await estadoDe(attempt, assessment, transaction)), counted: false, ignored: true };
    const borrador = limpiarBorrador(answers);
    if (borrador) await attempt.update({ draftAnswers: borrador }, { transaction });
    if (vencido(attempt)) {
      await finalizar({ attempt, assessment, user, transaction, porSalidas: false });
      return { ...(await estadoDe(attempt, assessment, transaction)), counted: false, expired: true };
    }
    if (assessment.exitMode === 'off') return { ...(await estadoDe(attempt, assessment, transaction)), counted: false, ignored: true };
    // La duración no puede superar el tiempo real desde la última señal del intento.
    const desde = new Date(attempt.lastBeatAt ?? attempt.createdAt).getTime();
    const maximo = Math.max(0, Math.ceil((clock.now().getTime() - desde) / 1000) + 2);
    const durationSeconds = Math.min(Math.round(durationMs / 1000), maximo);
    const { exit } = await registrarSalida({ attempt, assessment, user, transaction, eventId, kind, durationSeconds });
    return respuestaSalida(exit, await estadoDe(attempt, assessment, transaction));
  });
}

// Latido del intento cada 15 s con la pestaña visible. Si la página se recarga o se reabre (fresh) tras un hueco,
// ese hueco cuenta como salida; un hueco con la pestaña visible (sin red) se anota aparte y no penaliza.
export async function beat(user, attemptId, { fresh = false, offlineMs = 0, answers } = {}) {
  return sequelize.transaction(async (transaction) => {
    const { attempt, assessment } = await intentoPropio(user, attemptId, transaction);
    if (attempt.status !== 'in_progress') return estadoDe(attempt, assessment, transaction);
    const borrador = limpiarBorrador(answers);
    if (borrador) await attempt.update({ draftAnswers: borrador }, { transaction });
    if (vencido(attempt)) {
      await finalizar({ attempt, assessment, user, transaction, porSalidas: false });
      return { ...(await estadoDe(attempt, assessment, transaction)), expired: true };
    }
    const ahora = clock.now();
    const hueco = attempt.lastBeatAt ? Math.round((ahora.getTime() - new Date(attempt.lastBeatAt).getTime()) / 1000) : 0;
    let exit = null;
    if (assessment.exitMode !== 'off' && hueco > HUECO_SEGUNDOS) {
      const sinRed = offlineMs > 0 || !fresh;
      // Se descuentan los segundos normales entre latidos; la llave evita contar dos veces el mismo hueco.
      ({ exit } = await registrarSalida({
        attempt, assessment, user, transaction, eventId: `${sinRed ? 'offline' : 'gap'}-${new Date(attempt.lastBeatAt).getTime()}`,
        kind: sinRed ? 'offline' : 'gap', durationSeconds: Math.max(0, hueco - BEAT_SEGUNDOS),
      }));
    }
    if (!exit || exit.consequence !== 'finish') await attempt.update({ lastBeatAt: ahora }, { transaction });
    return respuestaSalida(exit, await estadoDe(attempt, assessment, transaction));
  });
}

export async function saveDraft(user, attemptId, { answers }) {
  return sequelize.transaction(async (transaction) => {
    const { attempt, assessment } = await intentoPropio(user, attemptId, transaction);
    if (attempt.status !== 'in_progress') throw conflict('ALREADY_SUBMITTED', 'Este intento ya fue enviado.');
    await attempt.update({ draftAnswers: limpiarBorrador(answers) ?? [] }, { transaction });
    if (vencido(attempt)) {
      await finalizar({ attempt, assessment, user, transaction, porSalidas: false });
      return { saved: true, expired: true };
    }
    return { saved: true };
  });
}

// Estado del intento para la página del examen (incluye el borrador para continuar).
export async function attemptState(user, attemptId) {
  return sequelize.transaction(async (transaction) => {
    const { attempt, assessment } = await intentoPropio(user, attemptId, transaction);
    if (attempt.status === 'in_progress' && vencido(attempt)) await finalizar({ attempt, assessment, user, transaction, porSalidas: false });
    return { ...(await estadoDe(attempt, assessment, transaction)), rules: reglasDeSalida(assessment), draftAnswers: attempt.draftAnswers ?? [] };
  });
}

// El estudiante explica sus salidas (por ejemplo, «se me cayó el internet»); el docente lo lee al revisar.
export async function justify(user, attemptId, { text }) {
  return sequelize.transaction(async (transaction) => {
    const { attempt } = await intentoPropio(user, attemptId, transaction);
    await attempt.update({ exitJustification: text.trim() }, { transaction });
    return { saved: true };
  });
}

// --- Revisión del docente ---

export async function exitReport(user, assessmentId) {
  const assessment = await accesoDocente(user, assessmentId);
  const intentos = await AssessmentAttempt.findAll({
    where: { assessmentId: assessment.id },
    include: [{ model: AttemptExit, as: 'exits' }, { model: User, as: 'student', attributes: ['id', 'displayName'] }],
    order: [[{ model: User, as: 'student' }, 'displayName', 'ASC'], ['id', 'ASC'], [{ model: AttemptExit, as: 'exits' }, 'id', 'ASC']],
  });
  return {
    rules: reglasDeSalida(assessment),
    note: 'Este control disuade, pero no prueba que alguien hizo trampa: una persona puede usar otro dispositivo, y una salida puede tener una causa legítima.',
    attempts: intentos.map((intento) => ({
      attemptId: intento.id, studentId: intento.studentId, displayName: intento.student?.displayName ?? '', status: intento.status,
      scorePct: intento.scorePct != null ? Number(intento.scorePct) : null, rulesAcceptedAt: intento.rulesAcceptedAt, reopenedUntil: intento.reopenedUntil,
      ...resumenSalidas(intento, intento.exits),
    })),
  };
}

async function intentoDelDocente(user, attemptId, transaction) {
  const attempt = attemptId ? await AssessmentAttempt.findByPk(attemptId, { lock: transaction.LOCK.UPDATE, transaction }) : null;
  if (!attempt) throw notFound('Intento no encontrado.');
  const assessment = await accesoDocente(user, attempt.assessmentId, { transaction });
  return { attempt, assessment };
}

async function recalcular(attempt, assessment, transaction) {
  const penaltyPct = await penalizacionTotal(attempt, assessment, transaction);
  await attempt.update({ penaltyPct, finalScorePct: attempt.status === 'submitted' ? notaFinal(attempt.scorePct, penaltyPct) : null }, { transaction });
}

// Anular una penalización: la nota final se recalcula sin tocar la nota de las respuestas.
export async function voidExit(user, exitId, { reason }) {
  return sequelize.transaction(async (transaction) => {
    const exit = exitId ? await AttemptExit.findByPk(exitId, { transaction }) : null;
    if (!exit) throw notFound('Salida no encontrada.');
    const { attempt, assessment } = await intentoDelDocente(user, exit.attemptId, transaction);
    if (exit.voidedAt) return resumenSalidas(attempt, await AttemptExit.findAll({ where: { attemptId: attempt.id }, transaction }));
    if (exit.consequence === 'finish') throw conflict('USE_REOPEN', 'Para anular una finalización, reabre el intento.');
    await exit.update({ voidedAt: clock.now(), voidedBy: user.id, voidReason: reason.trim() }, { transaction });
    await recalcular(attempt, assessment, transaction);
    await recordAudit({ actor: user, action: 'attempt.exit_voided', resourceType: 'attempt', resourceId: attempt.id, metadata: { exitId: exit.id, reason: reason.trim(), penaltyPct: Number(exit.penaltyPct) }, transaction });
    if (exit.consequence === 'penalty') {
      await enqueueNotification({
        courseId: assessment.courseId, category: 'grades', event: 'attempt.penalty_voided', itemType: 'attempt', itemId: attempt.id, version: String(exit.id),
        title: assessment.title, linkPath: `/estudiante/resultados/${attempt.id}`, recipients: [attempt.studentId], transaction,
      });
    }
    return resumenSalidas(attempt, await AttemptExit.findAll({ where: { attemptId: attempt.id }, order: [['id', 'ASC']], transaction }));
  });
}

// Anular la finalización: el intento vuelve a estar en curso por unos minutos, con lo que había respondido.
export async function reopenAttempt(user, attemptId, { reason, minutes }) {
  return sequelize.transaction(async (transaction) => {
    const { attempt, assessment } = await intentoDelDocente(user, attemptId, transaction);
    if (!attempt.finishedByExits) throw conflict('NOT_FINISHED_BY_EXITS', 'Solo se reabre un intento finalizado por salidas de pestaña.');
    if (assessment.status !== 'published') throw conflict('ASSESSMENT_CLOSED', 'La evaluación está cerrada: vuelve a publicarla para reabrir el intento.');
    await AttemptExit.update({ voidedAt: clock.now(), voidedBy: user.id, voidReason: reason.trim() }, { where: { attemptId: attempt.id, consequence: 'finish', voidedAt: null }, transaction });
    await AttemptAnswer.destroy({ where: { attemptId: attempt.id }, transaction });
    const ahora = clock.now();
    await attempt.update({
      status: 'in_progress', scorePct: null, earnedPoints: null, totalPoints: null, submittedAt: null, finalScorePct: null,
      finishedByExits: false, reopenedUntil: new Date(ahora.getTime() + minutes * 60000), lastBeatAt: ahora,
    }, { transaction });
    await recalcular(attempt, assessment, transaction);
    await recordAudit({ actor: user, action: 'attempt.reopened', resourceType: 'attempt', resourceId: attempt.id, metadata: { reason: reason.trim(), minutes }, transaction });
    return { attemptId: attempt.id, status: attempt.status, reopenedUntil: attempt.reopenedUntil };
  });
}

// Confirmar la revisión deja constancia de que el docente la vio.
export async function confirmExits(user, attemptId, { reason }) {
  return sequelize.transaction(async (transaction) => {
    const { attempt } = await intentoDelDocente(user, attemptId, transaction);
    await attempt.update({ exitsConfirmedAt: clock.now() }, { transaction });
    await recordAudit({ actor: user, action: 'attempt.exits_confirmed', resourceType: 'attempt', resourceId: attempt.id, metadata: { reason: reason.trim() }, transaction });
    return { confirmed: true };
  });
}
