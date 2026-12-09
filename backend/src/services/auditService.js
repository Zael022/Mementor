import { Op } from 'sequelize';
import { AuditLog, User, sequelize } from '../models/index.js';
import { pageMeta } from '../utils/http.js';
import { likeOp } from '../utils/sql.js';

// Resultado de una acción: las que terminan en fallo o rechazo se marcan como «failure».
const FALLA = /\.(failed|denied|rejected|blocked)$/;
export const resultadoDe = (action, metadata) => (metadata?.outcome === 'failure' || FALLA.test(action) ? 'failure' : 'success');

// Registra una acción sensible sin guardar datos privados.
export async function recordAudit({ actor, institutionId, action, resourceType, resourceId = null, metadata = null, transaction }) {
  await AuditLog.create({
    institutionId: institutionId ?? actor?.institutionId ?? null,
    actorId: actor?.id ?? null,
    action,
    resourceType,
    resourceId,
    metadataJson: metadata,
  }, { transaction });
}

// Filtros de la bitácora (componente 33). La institución sale siempre de la sesión, nunca de la consulta.
function filtrosDe(user, filtros = {}) {
  const where = { institutionId: user.role === 'platform_admin' ? null : user.institutionId };
  // «material.» filtra por grupo; una acción completa filtra exacta.
  if (filtros.action) where.action = filtros.action.endsWith('.') ? { [likeOp]: `${filtros.action.replace(/[\\%_]/g, (c) => `\\${c}`)}%` } : filtros.action;
  if (filtros.resourceType) where.resourceType = filtros.resourceType;
  if (filtros.actorId) where.actorId = filtros.actorId;
  if (filtros.from || filtros.to) {
    where.createdAt = {};
    if (filtros.from) where.createdAt[Op.gte] = filtros.from;
    if (filtros.to) where.createdAt[Op.lte] = filtros.to;
  }
  if (filtros.outcome === 'failure') {
    where[Op.and] = [{ [Op.or]: ['failed', 'denied', 'rejected', 'blocked'].map((final) => ({ action: { [likeOp]: `%.${final}` } })) }];
  } else if (filtros.outcome === 'success') {
    where[Op.and] = ['failed', 'denied', 'rejected', 'blocked'].map((final) => ({ action: { [Op.notLike]: `%.${final}` } }));
  }
  return where;
}

// Opciones disponibles para filtrar: solo lo que existe en la bitácora de la institución.
export async function auditFilters(user) {
  const where = filtrosDe(user);
  const [acciones, recursos, actores] = await Promise.all([
    AuditLog.findAll({ where, attributes: [[sequelize.fn('DISTINCT', sequelize.col('action')), 'action']], raw: true, limit: 300 }),
    AuditLog.findAll({ where, attributes: [[sequelize.fn('DISTINCT', sequelize.col('resource_type')), 'resourceType']], raw: true, limit: 100 }),
    AuditLog.findAll({ where: { ...where, actorId: { [Op.ne]: null } }, attributes: [[sequelize.fn('DISTINCT', sequelize.col('actor_id')), 'actorId']], raw: true, limit: 300 }),
  ]);
  const ids = actores.map((fila) => fila.actorId);
  const personas = ids.length ? await User.findAll({ where: { id: ids }, attributes: ['id', 'displayName'], order: [['displayName', 'ASC']] }) : [];
  return {
    actions: acciones.map((fila) => fila.action).sort(),
    resourceTypes: recursos.map((fila) => fila.resourceType).sort(),
    actors: personas.map((p) => ({ id: p.id, displayName: p.displayName })),
  };
}

// Consulta la bitácora de la institución del usuario.
export async function listAudit(user, pagination, filtros = {}) {
  const where = filtrosDe(user, filtros);
  const { rows, count } = await AuditLog.findAndCountAll({
    where,
    include: [{ model: User, as: 'actor', attributes: ['id', 'displayName'] }],
    order: [['id', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  const data = rows.map((row) => ({
    id: row.id,
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    actor: row.actor ? { id: row.actor.id, displayName: row.actor.displayName } : null,
    metadata: row.metadataJson,
    outcome: resultadoDe(row.action, row.metadataJson),
    createdAt: row.createdAt,
  }));
  return { data, meta: pageMeta(pagination, count) };
}
