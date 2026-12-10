import { Op } from 'sequelize';
import { Institution, SupportTicket, SupportTicketMessage, User, sequelize } from '../models/index.js';
import { forbidden, invalid, notFound } from '../utils/AppError.js';
import { revisarTexto } from '../utils/communityFilter.js';
import { clock } from '../utils/clock.js';
import { pageMeta } from '../utils/http.js';
import { recordAudit } from './auditService.js';

// Soporte e incidentes (componente 36).
// Quien abre ve sus solicitudes y la conversación pública. La dirección atiende las de su institución;
// la plataforma atiende las escaladas y las de personas sin institución. Las notas internas solo las ven quienes atienden.
const ESTADOS = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];

const esPlataforma = (user) => user.role === 'platform_admin';
const atiende = (user, ticket) => (esPlataforma(user) && (ticket.escalated || ticket.institutionId === null))
  || (user.role === 'institution_admin' && ticket.institutionId === user.institutionId);

const persona = (u) => (u ? { id: u.id, displayName: u.displayName } : null);
const ticketDto = (t, user) => ({
  id: t.id, subject: t.subject, category: t.category, priority: t.priority, status: t.status, escalated: Boolean(t.escalated),
  institution: t.institution ? { id: t.institution.id, name: t.institution.name } : null,
  requester: persona(t.requester), assignee: persona(t.assignee),
  canHandle: atiende(user, t), mine: t.requesterId === user.id,
  createdAt: t.createdAt, updatedAt: t.updatedAt, resolvedAt: t.resolvedAt,
});
const incluir = [
  { model: User, as: 'requester', attributes: ['id', 'displayName'] },
  { model: User, as: 'assignee', attributes: ['id', 'displayName'] },
  { model: Institution, as: 'institution', attributes: ['id', 'name'] },
];

function limpiar(texto) {
  const revision = revisarTexto(texto);
  // En soporte a veces hace falta un correo de contacto: solo se bloquean insultos y enlaces peligrosos.
  if (revision.bloqueo && revision.bloqueo.code !== 'PERSONAL_DATA') throw invalid(revision.bloqueo.message, { code: revision.bloqueo.code });
  return texto;
}

export async function abrirTicket(user, { subject, body, category = 'other', priority = 'normal' }) {
  limpiar(`${subject}\n${body}`);
  return sequelize.transaction(async (transaction) => {
    const ticket = await SupportTicket.create({
      institutionId: user.institutionId ?? null, requesterId: user.id, subject, category, priority, status: 'open',
    }, { transaction });
    await SupportTicketMessage.create({ ticketId: ticket.id, authorId: user.id, body }, { transaction });
    await recordAudit({ actor: user, action: 'support_ticket.opened', resourceType: 'support_ticket', resourceId: ticket.id, metadata: { category, priority }, transaction });
    return { id: ticket.id, status: ticket.status };
  });
}

// Bandeja: «mine» para lo propio; «queue» para quien atiende.
export async function listarTickets(user, { vista = 'mine', status, pagination }) {
  const where = {};
  if (vista === 'queue') {
    if (user.role === 'institution_admin') where.institutionId = user.institutionId;
    else if (esPlataforma(user)) where[Op.or] = [{ escalated: true }, { institutionId: null }];
    else throw forbidden('Solo la dirección o la plataforma atienden solicitudes.');
  } else {
    where.requesterId = user.id;
  }
  if (status && ESTADOS.includes(status)) where.status = status;
  const { rows, count } = await SupportTicket.findAndCountAll({ where, include: incluir, order: [['updatedAt', 'DESC'], ['id', 'DESC']], limit: pagination.limit, offset: pagination.offset });
  return { data: rows.map((t) => ticketDto(t, user)), meta: pageMeta(pagination, count) };
}

async function cargar(user, ticketId) {
  const ticket = ticketId ? await SupportTicket.findByPk(ticketId, { include: incluir }) : null;
  // Lo ajeno se trata como inexistente para no revelar solicitudes de otras personas.
  if (!ticket || (ticket.requesterId !== user.id && !atiende(user, ticket))) throw notFound('Solicitud no encontrada.');
  return ticket;
}

export async function verTicket(user, ticketId) {
  const ticket = await cargar(user, ticketId);
  const puedeAtender = atiende(user, ticket);
  const mensajes = await SupportTicketMessage.findAll({
    where: { ticketId: ticket.id, ...(puedeAtender ? {} : { internal: false }) },
    include: [{ model: User, as: 'author', attributes: ['id', 'displayName'] }],
    order: [['id', 'ASC']],
  });
  return {
    ...ticketDto(ticket, user),
    messages: mensajes.map((m) => ({ id: m.id, body: m.body, internal: Boolean(m.internal), author: persona(m.author), createdAt: m.createdAt })),
  };
}

export async function responder(user, ticketId, { body, internal = false }) {
  const ticket = await cargar(user, ticketId);
  const puedeAtender = atiende(user, ticket);
  if (internal && !puedeAtender) throw forbidden('Solo quien atiende escribe notas internas.');
  if (ticket.status === 'closed') throw invalid('La solicitud está cerrada. Abre una nueva si el problema sigue.');
  limpiar(body);
  await sequelize.transaction(async (transaction) => {
    await SupportTicketMessage.create({ ticketId: ticket.id, authorId: user.id, body, internal }, { transaction });
    // Si responde quien abrió y estaba en espera, vuelve a la bandeja.
    const cambios = { updatedAt: clock.now() };
    if (!puedeAtender && ['waiting', 'resolved'].includes(ticket.status)) cambios.status = 'open';
    await ticket.update(cambios, { transaction });
  });
  return verTicket(user, ticket.id);
}

// Estado, responsable, prioridad o escalado a la plataforma.
export async function gestionar(user, ticketId, { status, assigneeId, priority, escalated }) {
  const ticket = await cargar(user, ticketId);
  if (!atiende(user, ticket)) throw forbidden('Solo quien atiende cambia la solicitud.');
  const cambios = {};
  if (status !== undefined) {
    cambios.status = status;
    cambios.resolvedAt = ['resolved', 'closed'].includes(status) ? (ticket.resolvedAt ?? clock.now()) : null;
  }
  if (priority !== undefined) cambios.priority = priority;
  if (escalated !== undefined) {
    // Solo la dirección escala; la plataforma puede devolver la solicitud a la institución.
    if (escalated && user.role !== 'institution_admin') throw invalid('La solicitud ya está con la plataforma.');
    if (!escalated && ticket.institutionId === null) throw invalid('Esta solicitud no tiene institución a la que volver.');
    cambios.escalated = escalated;
    if (escalated !== Boolean(ticket.escalated)) cambios.assigneeId = null;
  }
  if (assigneeId !== undefined && assigneeId !== null) {
    const responsable = await User.findByPk(assigneeId, { attributes: ['id', 'role', 'institutionId', 'status'] });
    const escalada = cambios.escalated ?? ticket.escalated;
    const valido = responsable && responsable.status === 'active' && (escalada || ticket.institutionId === null
      ? responsable.role === 'platform_admin'
      : responsable.role === 'institution_admin' && responsable.institutionId === ticket.institutionId);
    if (!valido) throw invalid('El responsable debe ser alguien que atienda esta solicitud.');
    cambios.assigneeId = responsable.id;
  } else if (assigneeId === null) {
    cambios.assigneeId = null;
  }
  await sequelize.transaction(async (transaction) => {
    await ticket.update(cambios, { transaction });
    await recordAudit({
      actor: user, institutionId: ticket.institutionId, action: 'support_ticket.updated', resourceType: 'support_ticket', resourceId: ticket.id,
      metadata: { fields: Object.keys(cambios), status: cambios.status, escalated: cambios.escalated }, transaction,
    });
  });
  return verTicket(user, ticket.id);
}

// Personas que pueden atender la solicitud (para elegir responsable).
export async function responsablesPosibles(user, ticketId) {
  const ticket = await cargar(user, ticketId);
  if (!atiende(user, ticket)) throw forbidden();
  const where = ticket.escalated || ticket.institutionId === null
    ? { role: 'platform_admin', status: 'active' }
    : { role: 'institution_admin', institutionId: ticket.institutionId, status: 'active' };
  const filas = await User.findAll({ where, attributes: ['id', 'displayName'], order: [['displayName', 'ASC']], limit: 100 });
  return filas.map(persona);
}
