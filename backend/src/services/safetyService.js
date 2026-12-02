import { Op } from 'sequelize';
import {
  ClassFeedback, ClassFeedbackAuthor, ClassSession, Course, ForumPost, ForumRoom, ForumSanction, ForumTopic, Institution, Lesson, SafetyAlert, User, sequelize,
} from '../models/index.js';
import { CATEGORIAS_GRAVES } from '../models/Community.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { recordAudit } from './auditService.js';
import { appUrl, isMailConfigured, sendMail } from './mailService.js';

// Alertas graves y acceso de la dirección «rompiendo el vidrio» (Parte C).
// La dirección no puede listar ni leer foros ni retroalimentación: solo ve la bandeja (categoría, fecha y lugar).
// Para ver el contenido abre la alerta con un motivo; queda en la bitácora qué vio y si conoció la identidad.

export const NOMBRE_CATEGORIA = {
  threat_violence: 'Amenazas o violencia', harassment: 'Acoso o bullying', discrimination: 'Discriminación', sexual: 'Contenido sexual',
  self_harm: 'Riesgo de autolesión', personal_data: 'Exposición de datos personales', academic_fraud: 'Fraude académico organizado', other: 'Otro',
};
const URGENTES = ['self_harm', 'threat_violence'];
const CONTEXTO = 3;

// Crea una alerta (o reutiliza la abierta del mismo objetivo y categoría). Las urgentes avisan de inmediato a la dirección.
export async function createAlert({ institutionId, source, category, targetType, targetId, placeLabel, reporterId = null, reportReason = null, transaction }) {
  if (!CATEGORIAS_GRAVES.includes(category)) throw invalid('Categoría no válida.');
  const existente = await SafetyAlert.findOne({ where: { targetType, targetId, category, status: { [Op.ne]: 'closed' } }, transaction });
  if (existente) return existente;
  const alerta = await SafetyAlert.create({
    institutionId, source, category, urgent: URGENTES.includes(category), targetType, targetId, placeLabel: String(placeLabel).slice(0, 200), reporterId, reportReason,
  }, { transaction });
  if (alerta.urgent) {
    const avisar = () => avisarUrgente(alerta).catch(() => {});
    if (transaction) transaction.afterCommit(avisar);
    else await avisar();
  }
  return alerta;
}

// Correo a la dirección sin contenido ni identidades: solo que hay una alerta urgente y dónde abrirla.
async function avisarUrgente(alerta) {
  if (!isMailConfigured()) return;
  const direccion = await User.findAll({ where: { institutionId: alerta.institutionId, role: 'institution_admin', status: 'active' }, attributes: ['email', 'displayName'] });
  for (const persona of direccion) {
    await sendMail({
      to: persona.email,
      subject: `Alerta urgente en MENTOR IA: ${NOMBRE_CATEGORIA[alerta.category]}`,
      text: `Hola, ${persona.displayName}:\n\nHay una alerta urgente (${NOMBRE_CATEGORIA[alerta.category]}) en ${alerta.placeLabel}. Por privacidad, este correo no incluye el contenido.\n\nÁbrela en MENTOR y sigue el protocolo de tu institución: ${appUrl()}/admin/alertas\n\nSi hay peligro inmediato, llama al 9-1-1.`,
    });
  }
}

const alertaDto = (fila) => ({
  id: fila.id, source: fila.source, category: fila.category, categoryName: NOMBRE_CATEGORIA[fila.category], urgent: fila.urgent,
  placeLabel: fila.placeLabel, status: fila.status, createdAt: fila.createdAt, openedAt: fila.openedAt, closedAt: fila.closedAt, closingNote: fila.closingNote,
});

// Bandeja: solo metadatos. La administración la gestiona; la auditoría la ve en solo lectura.
export async function listAlerts(user, { status } = {}) {
  if (!['institution_admin', 'auditor'].includes(user.role)) throw forbidden();
  const where = { institutionId: user.institutionId };
  if (status) where.status = status;
  const filas = await SafetyAlert.findAll({ where, order: [['urgent', 'DESC'], ['createdAt', 'DESC']], limit: 300 });
  const institucion = await Institution.findByPk(user.institutionId, { attributes: ['safetyProtocol'] });
  return { alerts: filas.map(alertaDto), protocol: institucion?.safetyProtocol || null };
}

async function cargarAlerta(user, alertId) {
  if (user.role !== 'institution_admin') throw forbidden('Solo la dirección de la institución abre alertas.');
  const alerta = alertId ? await SafetyAlert.findByPk(alertId) : null;
  if (!alerta || alerta.institutionId !== user.institutionId) throw notFound('Alerta no encontrada.');
  return alerta;
}

const publicoPost = (post, { conAutor }) => ({
  id: post.id, body: post.body, createdAt: post.createdAt, hidden: Boolean(post.hiddenAt), deleted: Boolean(post.deletedAt),
  ...(conAutor ? { author: post.author ? { id: post.author.id, displayName: post.author.displayName, email: post.author.email } : null } : {}),
});

// Abre una alerta con motivo: devuelve solo el mensaje señalado y el contexto mínimo (3 antes y 3 después del mismo tema).
export async function openAlert(user, alertId, { reason, revealIdentity = false }) {
  const alerta = await cargarAlerta(user, alertId);
  const motivo = String(reason || '').trim();
  if (motivo.length < 10) throw invalid('Escribe el motivo para abrir la alerta (al menos 10 caracteres).');
  const conAutor = Boolean(revealIdentity) && alerta.category !== 'other';
  let contenido;
  const vistos = [];
  if (alerta.targetType === 'forum_post') {
    const post = await ForumPost.findByPk(alerta.targetId, { include: [{ model: User, as: 'author', attributes: ['id', 'displayName', 'email'] }] });
    if (!post) throw notFound('El mensaje ya no existe.');
    const tema = await ForumTopic.findByPk(post.topicId, { attributes: ['id', 'title'] });
    const incluir = [{ model: User, as: 'author', attributes: ['id', 'displayName', 'email'] }];
    const antes = await ForumPost.findAll({ where: { topicId: post.topicId, id: { [Op.lt]: post.id } }, order: [['id', 'DESC']], limit: CONTEXTO, include: incluir });
    const despues = await ForumPost.findAll({ where: { topicId: post.topicId, id: { [Op.gt]: post.id } }, order: [['id', 'ASC']], limit: CONTEXTO, include: incluir });
    // En el contexto, la identidad solo del autor del mensaje señalado; los demás aparecen sin nombre.
    contenido = {
      type: 'forum_post', topic: tema?.title ?? '',
      flagged: publicoPost(post, { conAutor }),
      before: antes.reverse().map((fila) => publicoPost(fila, { conAutor: false })),
      after: despues.map((fila) => publicoPost(fila, { conAutor: false })),
    };
    vistos.push(...[...antes, post, ...despues].map((fila) => `forum_post:${fila.id}`));
  } else {
    const retro = await ClassFeedback.findByPk(alerta.targetId);
    if (!retro) throw notFound('La retroalimentación ya no existe.');
    let autor = null;
    if (conAutor) {
      const vinculo = await ClassFeedbackAuthor.findOne({ where: { feedbackId: retro.id } });
      const persona = vinculo ? await User.findByPk(vinculo.studentId, { attributes: ['id', 'displayName', 'email'] }) : null;
      autor = persona ? { id: persona.id, displayName: persona.displayName, email: persona.email } : null;
    }
    contenido = {
      type: 'class_feedback',
      flagged: { id: retro.id, comment: retro.comment, partText: retro.partText, categories: retro.categories, createdAt: retro.createdAt, hidden: Boolean(retro.hiddenAt), ...(conAutor ? { author: autor } : {}) },
    };
    vistos.push(`class_feedback:${retro.id}`);
  }
  await sequelize.transaction(async (transaction) => {
    if (alerta.status === 'open') await alerta.update({ status: 'in_review', openedBy: user.id, openedAt: clock.now() }, { transaction });
    await recordAudit({ actor: user, action: 'safety_alert.opened', resourceType: 'safety_alert', resourceId: alerta.id, metadata: { reason: motivo.slice(0, 500), viewed: vistos, identityRevealed: conAutor, category: alerta.category }, transaction });
  });
  return { alert: alertaDto(alerta), content: contenido, reportReason: alerta.reportReason };
}

// Acciones tras abrir la alerta: ocultar o volver a mostrar, advertir, suspender temporalmente o cerrar con una nota. Todas auditadas.
export async function actOnAlert(user, alertId, { action, note, days }) {
  const alerta = await cargarAlerta(user, alertId);
  if (!alerta.openedAt) throw conflict('ALERT_NOT_OPENED', 'Primero abre la alerta con un motivo.');
  if (alerta.status === 'closed') throw conflict('ALERT_CLOSED', 'La alerta ya está cerrada.');
  const nota = String(note || '').trim().slice(0, 500) || null;
  const autorId = await autorDe(alerta);
  await sequelize.transaction(async (transaction) => {
    if (action === 'hide') {
      if (alerta.targetType === 'forum_post') await ForumPost.update({ hiddenAt: clock.now(), hiddenBy: user.id }, { where: { id: alerta.targetId }, transaction });
      else await ClassFeedback.update({ hiddenAt: clock.now() }, { where: { id: alerta.targetId }, transaction });
    } else if (action === 'restore') {
      // Vuelve a mostrar un mensaje que se ocultó mientras se revisaba.
      if (alerta.targetType === 'forum_post') await ForumPost.update({ hiddenAt: null, hiddenBy: null }, { where: { id: alerta.targetId }, transaction });
      else await ClassFeedback.update({ hiddenAt: null }, { where: { id: alerta.targetId }, transaction });
    } else if (action === 'warn' || action === 'suspend') {
      if (!autorId) throw conflict('NO_AUTHOR', 'No se encontró a la persona autora.');
      const dias = Math.min(Math.max(Number(days) || 3, 1), 30);
      await ForumSanction.create({
        institutionId: alerta.institutionId, userId: autorId, kind: action === 'warn' ? 'warning' : 'suspension',
        until: action === 'suspend' ? new Date(clock.now().getTime() + dias * 86400000) : null, note: nota, createdBy: user.id,
      }, { transaction });
    } else if (action === 'close') {
      if (!nota) throw invalid('Escribe una nota para cerrar la alerta.');
      await alerta.update({ status: 'closed', closedBy: user.id, closedAt: clock.now(), closingNote: nota }, { transaction });
    } else {
      throw invalid('Acción no válida.');
    }
    await recordAudit({ actor: user, action: `safety_alert.${action}`, resourceType: 'safety_alert', resourceId: alerta.id, metadata: { note: nota, days: action === 'suspend' ? days : undefined }, transaction });
  });
  return alertaDto(await SafetyAlert.findByPk(alerta.id));
}

async function autorDe(alerta) {
  if (alerta.targetType === 'forum_post') return (await ForumPost.findByPk(alerta.targetId, { attributes: ['authorId'] }))?.authorId ?? null;
  return (await ClassFeedbackAuthor.findOne({ where: { feedbackId: alerta.targetId } }))?.studentId ?? null;
}

// Protocolo de la institución ante alertas urgentes (texto libre de la administración).
export async function updateProtocol(user, { protocol }) {
  if (user.role !== 'institution_admin') throw forbidden();
  const institucion = await Institution.findByPk(user.institutionId);
  await institucion.update({ safetyProtocol: String(protocol || '').trim() || null });
  await recordAudit({ actor: user, action: 'safety_protocol.updated', resourceType: 'institution', resourceId: institucion.id });
  return { protocol: institucion.safetyProtocol };
}

// Lugar legible de un objetivo, sin contenido (para la bandeja).
export async function lugarDe(targetType, objetivo) {
  if (targetType === 'forum_post') {
    const sala = await ForumRoom.findByPk(objetivo.roomId);
    const curso = sala?.courseId ? await Course.findByPk(sala.courseId, { attributes: ['title'] }) : null;
    return `${sala?.audience === 'teachers' ? 'Sala de docentes' : 'Sala de estudiantes'}${curso ? ` · ${curso.title}` : ' · Institución'}`;
  }
  const curso = await Course.findByPk(objetivo.courseId, { attributes: ['title'] });
  const clase = objetivo.sessionId ? await ClassSession.findByPk(objetivo.sessionId, { attributes: ['title'] }) : await Lesson.findByPk(objetivo.lessonId, { attributes: ['title'] });
  return `Retroalimentación · ${curso?.title ?? 'Curso'} · ${clase?.title ?? 'Clase'}`;
}

// Conservación: las alertas cerradas se borran a los 24 meses (la bitácora de auditoría se mantiene).
export async function purgeClosedAlerts({ keepMonths = Number(process.env.SAFETY_ALERT_KEEP_MONTHS ?? 24) } = {}) {
  const limite = new Date(clock.now());
  limite.setMonth(limite.getMonth() - keepMonths);
  return SafetyAlert.destroy({ where: { status: 'closed', closedAt: { [Op.lt]: limite } } });
}
