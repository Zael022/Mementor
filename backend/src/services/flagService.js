import { Op } from 'sequelize';
import { FeatureFlag, Institution, sequelize } from '../models/index.js';
import { invalid, notFound } from '../utils/AppError.js';
import { recordAudit } from './auditService.js';

// Feature flags (componente 30): un valor global y excepciones por institución.
// Solo la plataforma los cambia; cada cambio queda en la bitácora con el valor anterior (historial).

const dto = (fila) => ({
  id: fila.id, key: fila.flagKey, description: fila.description, enabled: Boolean(fila.enabled),
  institutionId: fila.institutionId, updatedAt: fila.updatedAt,
});

export async function listarFlags() {
  const filas = await FeatureFlag.findAll({ order: [['flagKey', 'ASC'], ['institutionId', 'ASC']] });
  const globales = filas.filter((fila) => fila.institutionId === null);
  return globales.map((global) => ({
    ...dto(global),
    overrides: filas.filter((fila) => fila.flagKey === global.flagKey && fila.institutionId !== null).map(dto),
  }));
}

// Crea o cambia un flag global o la excepción de una institución.
export async function guardarFlag(actor, key, { enabled, description, institutionId = null }) {
  if (institutionId && !(await Institution.findByPk(institutionId))) throw notFound('Institución no encontrada.');
  if (institutionId && !(await FeatureFlag.findOne({ where: { flagKey: key, institutionId: null } }))) {
    throw invalid('Primero crea el flag global; luego agrega excepciones por institución.');
  }
  return sequelize.transaction(async (transaction) => {
    const previo = await FeatureFlag.findOne({ where: { flagKey: key, institutionId }, transaction });
    const antes = previo ? Boolean(previo.enabled) : null;
    const cambios = { enabled, updatedBy: actor.id, ...(description !== undefined ? { description } : {}) };
    const fila = previo ? await previo.update(cambios, { transaction }) : await FeatureFlag.create({ flagKey: key, institutionId, ...cambios }, { transaction });
    await recordAudit({
      actor, institutionId: null, action: 'feature_flag.changed', resourceType: 'feature_flag', resourceId: fila.id,
      metadata: { key, institutionId, before: antes, after: enabled }, transaction,
    });
    return dto(fila);
  });
}

// Quitar una excepción devuelve la institución al valor global.
export async function quitarExcepcion(actor, key, institutionId) {
  await sequelize.transaction(async (transaction) => {
    const fila = await FeatureFlag.findOne({ where: { flagKey: key, institutionId }, transaction });
    if (!fila) return;
    await fila.destroy({ transaction });
    await recordAudit({ actor, institutionId: null, action: 'feature_flag.override_removed', resourceType: 'feature_flag', resourceId: fila.id, metadata: { key, institutionId }, transaction });
  });
  return { removed: true };
}

// Valores efectivos para una persona: la excepción de su institución manda sobre el global.
export async function flagsEfectivos(user) {
  // «IN (NULL, …)» no encuentra los nulos en SQL: el global se pide aparte con IS NULL.
  const alcance = [{ institutionId: null }, ...(user.institutionId ? [{ institutionId: user.institutionId }] : [])];
  const filas = await FeatureFlag.findAll({ where: { [Op.or]: alcance }, raw: true });
  const salida = {};
  for (const fila of filas.filter((f) => f.institutionId === null)) salida[fila.flagKey] = Boolean(fila.enabled);
  for (const fila of filas.filter((f) => f.institutionId !== null)) salida[fila.flagKey] = Boolean(fila.enabled);
  return salida;
}

export async function flagActivo(user, key) {
  return Boolean((await flagsEfectivos(user))[key]);
}
