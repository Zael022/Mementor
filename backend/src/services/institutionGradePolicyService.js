import { Institution, sequelize } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
import { recordAudit } from './auditService.js';

const toDto = (institution) => ({
  scale: institution.gradeScale,
  rounding: institution.gradeRounding,
  passingPct: Number(institution.gradePassingPct),
});

export async function getInstitutionGradePolicy(user) {
  const institution = await Institution.findByPk(user.institutionId);
  if (!institution) throw notFound('Institución no encontrada.');
  return toDto(institution);
}

export async function saveInstitutionGradePolicy(user, changes) {
  return sequelize.transaction(async (transaction) => {
    const institution = await Institution.findByPk(user.institutionId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!institution) throw notFound('Institución no encontrada.');
    const before = toDto(institution);
    await institution.update({ gradeScale: changes.scale, gradeRounding: changes.rounding, gradePassingPct: changes.passingPct }, { transaction });
    const after = toDto(institution);
    await recordAudit({ actor: user, action: 'institution.grade_policy_changed', resourceType: 'institution', resourceId: institution.id, metadata: { before, after }, transaction });
    return after;
  });
}
