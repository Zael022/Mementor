import * as flags from '../services/flagService.js';
import { saludDelSistema } from '../services/healthService.js';
import * as soporte from '../services/supportService.js';
import * as hallazgos from '../services/findingService.js';
import * as institucion from '../services/institutionSetupService.js';
import * as informes from '../services/reportService.js';
import { cuentasGlobales } from '../services/platformAccountsService.js';
import { flagKeySchema } from '../validators/schemas.js';
import { invalid } from '../utils/AppError.js';
import { readId, readPagination } from '../utils/http.js';

// Fase 4a: flags, salud, soporte, auditoría, institución, informes y cuentas globales.
const idDe = (req, nombre) => readId(req.params[nombre]);
function clave(req) {
  const resultado = flagKeySchema.safeParse(req.params.key);
  if (!resultado.success) throw invalid('Nombre de flag no válido.');
  return resultado.data;
}

export const listFlags = async (req, res) => res.json({ data: await flags.listarFlags() });
export const saveFlag = async (req, res) => res.json({ data: await flags.guardarFlag(req.user, clave(req), req.body) });
export const removeFlagOverride = async (req, res) => res.json({ data: await flags.quitarExcepcion(req.user, clave(req), idDe(req, 'institutionId')) });
export const myFlags = async (req, res) => res.json({ data: await flags.flagsEfectivos(req.user) });

export const systemHealth = async (req, res) => res.json({ data: await saludDelSistema() });
export const globalAccounts = async (req, res) => {
  const { q, role, status } = req.query;
  res.json(await cuentasGlobales({ q, role, status, institutionId: req.query.institutionId ? readId(req.query.institutionId) : null, pagination: readPagination(req.query) }));
};

export const openTicket = async (req, res) => res.status(201).json({ data: await soporte.abrirTicket(req.user, req.body) });
export const listTickets = async (req, res) => res.json(await soporte.listarTickets(req.user, { vista: req.query.view === 'queue' ? 'queue' : 'mine', status: req.query.status, pagination: readPagination(req.query) }));
export const getTicket = async (req, res) => res.json({ data: await soporte.verTicket(req.user, idDe(req, 'ticketId')) });
export const replyTicket = async (req, res) => res.status(201).json({ data: await soporte.responder(req.user, idDe(req, 'ticketId'), req.body) });
export const updateTicket = async (req, res) => res.json({ data: await soporte.gestionar(req.user, idDe(req, 'ticketId'), req.body) });
export const ticketAssignees = async (req, res) => res.json({ data: await soporte.responsablesPosibles(req.user, idDe(req, 'ticketId')) });

export const listFindings = async (req, res) => res.json({ data: await hallazgos.listarHallazgos(req.user, { status: ['open', 'acknowledged', 'resolved'].includes(req.query.status) ? req.query.status : undefined }) });
export const createFinding = async (req, res) => res.status(201).json({ data: await hallazgos.crearHallazgo(req.user, req.body) });
export const updateFinding = async (req, res) => res.json({ data: await hallazgos.actualizarHallazgo(req.user, idDe(req, 'findingId'), req.body) });

export const listPeriods = async (req, res) => res.json({ data: await institucion.listarPeriodos(req.user) });
export const createPeriod = async (req, res) => res.status(201).json({ data: await institucion.crearPeriodo(req.user, req.body) });
export const deletePeriod = async (req, res) => { await institucion.borrarPeriodo(req.user, idDe(req, 'periodId')); res.status(204).end(); };
export const listGroups = async (req, res) => res.json({ data: await institucion.listarGrupos(req.user) });
export const createGroup = async (req, res) => res.status(201).json({ data: await institucion.crearGrupo(req.user, req.body) });
export const deleteGroup = async (req, res) => { await institucion.borrarGrupo(req.user, idDe(req, 'groupId')); res.status(204).end(); };
export const groupMembers = async (req, res) => res.json({ data: await institucion.miembrosDelGrupo(req.user, idDe(req, 'groupId')) });
export const addGroupMembers = async (req, res) => res.json({ data: await institucion.agregarMiembros(req.user, idDe(req, 'groupId'), req.body) });
export const removeGroupMember = async (req, res) => res.json({ data: await institucion.quitarMiembro(req.user, idDe(req, 'groupId'), idDe(req, 'userId')) });
export const importUsers = async (req, res) => res.json({ data: await institucion.importarPersonas(req.user, req.body) });
export const policies = async (req, res) => res.json({ data: await institucion.politicas(req.user) });

export const academicAnalytics = async (req, res) => res.json({ data: await informes.analiticaInstitucional(req.user, { groupId: req.query.groupId ? readId(req.query.groupId) : null }) });
export const listReports = async (req, res) => res.json({ data: informes.informesDisponibles(req.user) });
export async function downloadReport(req, res) {
  const key = String(req.params.key || '');
  const filtros = key === 'academic' && req.query.groupId ? { groupId: readId(req.query.groupId) } : {};
  const csv = await informes.informeCsv(req.user, key, filtros);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="informe-${key}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(csv);
}
