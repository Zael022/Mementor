import { Op } from 'sequelize';
import { Institution, User } from '../models/index.js';
import { pageMeta } from '../utils/http.js';
import { likeOp } from '../utils/sql.js';
import { escapeLike } from './userService.js';

// Panel de plataforma (componente 29): cuentas de todas las instituciones, solo lectura y sin datos sensibles.
const ROLES = ['institution_admin', 'teacher', 'student', 'auditor', 'platform_admin', 'learner'];

export async function cuentasGlobales({ q, role, institutionId, status, pagination }) {
  const where = {};
  if (role && ROLES.includes(role)) where.role = role;
  if (status && ['active', 'invited', 'disabled'].includes(status)) where.status = status;
  if (institutionId) where.institutionId = institutionId;
  const texto = typeof q === 'string' ? q.trim().slice(0, 100) : '';
  if (texto) where[Op.or] = [{ displayName: { [likeOp]: `%${escapeLike(texto)}%` } }, { email: { [likeOp]: `%${escapeLike(texto)}%` } }];
  const { rows, count } = await User.findAndCountAll({
    where,
    attributes: ['id', 'displayName', 'email', 'role', 'status', 'isDemo', 'institutionId', 'createdAt'],
    include: [{ model: Institution, as: 'institution', attributes: ['id', 'name'], required: false }],
    order: [['displayName', 'ASC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  return {
    data: rows.map((u) => ({
      id: u.id, displayName: u.displayName, email: u.email, role: u.role, status: u.status, isDemo: Boolean(u.isDemo),
      institution: u.institution ? { id: u.institution.id, name: u.institution.name } : null,
      createdAt: u.createdAt,
    })),
    meta: pageMeta(pagination, count),
  };
}
