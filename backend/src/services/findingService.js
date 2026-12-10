import { AuditFinding, Course, User, sequelize } from '../models/index.js';
import { forbidden, invalid, notFound } from '../utils/AppError.js';
import { recordAudit } from './auditService.js';

// Centro de auditoría (componente 28): hallazgos propios con alcance explícito.
// La auditoría los escribe (nunca cambia datos de la institución); la dirección los reconoce o resuelve con su respuesta.
const dto = (f) => ({
  id: f.id, title: f.title, description: f.description, severity: f.severity, status: f.status,
  scopeType: f.scopeType, scopeRef: f.scopeRef, evidence: f.evidenceJson || [],
  response: f.response, auditor: f.auditor ? { id: f.auditor.id, displayName: f.auditor.displayName } : null,
  createdAt: f.createdAt, updatedAt: f.updatedAt,
});

// El alcance debe existir dentro de la institución: un curso o una persona de ella.
async function comprobarAlcance(user, scopeType, scopeRef) {
  if (scopeType === 'institution') return null;
  if (!scopeRef) throw invalid('Indica a qué se refiere el hallazgo.');
  if (scopeType === 'course') {
    if (!(await Course.findOne({ where: { id: Number(scopeRef) || 0, institutionId: user.institutionId } }))) throw invalid('El curso no existe en tu institución.');
  } else if (scopeType === 'user') {
    if (!(await User.findOne({ where: { id: Number(scopeRef) || 0, institutionId: user.institutionId } }))) throw invalid('La persona no existe en tu institución.');
  }
  return String(scopeRef).slice(0, 120);
}

export async function listarHallazgos(user, { status } = {}) {
  const where = { institutionId: user.institutionId };
  if (status) where.status = status;
  const filas = await AuditFinding.findAll({ where, include: [{ model: User, as: 'auditor', attributes: ['id', 'displayName'] }], order: [['id', 'DESC']], limit: 500 });
  return filas.map(dto);
}

export async function crearHallazgo(user, { title, description, severity, scopeType, scopeRef, evidence = [] }) {
  const alcance = await comprobarAlcance(user, scopeType, scopeRef);
  return sequelize.transaction(async (transaction) => {
    const fila = await AuditFinding.create({
      institutionId: user.institutionId, auditorId: user.id, title, description, severity, scopeType, scopeRef: alcance, evidenceJson: evidence,
    }, { transaction });
    await recordAudit({ actor: user, action: 'audit_finding.created', resourceType: 'audit_finding', resourceId: fila.id, metadata: { severity, scopeType }, transaction });
    fila.auditor = user;
    return dto(fila);
  });
}

async function cargar(user, id) {
  const fila = id ? await AuditFinding.findOne({ where: { id, institutionId: user.institutionId }, include: [{ model: User, as: 'auditor', attributes: ['id', 'displayName'] }] }) : null;
  if (!fila) throw notFound('Hallazgo no encontrado.');
  return fila;
}

// La auditoría corrige su hallazgo mientras siga abierto; la dirección responde y cambia el estado.
export async function actualizarHallazgo(user, id, cambios) {
  const fila = await cargar(user, id);
  const datos = {};
  if (user.role === 'auditor') {
    if (fila.auditorId !== user.id) throw forbidden('Solo quien escribió el hallazgo lo corrige.');
    if (fila.status !== 'open') throw invalid('El hallazgo ya fue atendido; crea uno nuevo si hace falta.');
    for (const campo of ['title', 'description', 'severity']) if (cambios[campo] !== undefined) datos[campo] = cambios[campo];
    if (cambios.status || cambios.response) throw forbidden('La respuesta y el estado los da la dirección.');
  } else if (user.role === 'institution_admin') {
    if (cambios.title || cambios.description || cambios.severity) throw forbidden('La dirección no edita el hallazgo; responde.');
    if (cambios.status !== undefined) datos.status = cambios.status;
    if (cambios.response !== undefined) { datos.response = cambios.response; datos.respondedBy = user.id; }
  } else {
    throw forbidden();
  }
  await sequelize.transaction(async (transaction) => {
    await fila.update(datos, { transaction });
    await recordAudit({ actor: user, action: 'audit_finding.updated', resourceType: 'audit_finding', resourceId: fila.id, metadata: { fields: Object.keys(datos), status: datos.status }, transaction });
  });
  return dto(fila);
}
