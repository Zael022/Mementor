import { Op } from 'sequelize';
import {
  Assessment, AssessmentAttempt, AttendanceRecord, Course, Enrollment, Lesson, LessonProgress, StudentGroup, StudentGroupMember, SupportTicket,
  User, Institution,
} from '../models/index.js';
import { forbidden, invalid } from '../utils/AppError.js';
import { aCsv } from '../utils/csv.js';
import { listAudit, resultadoDe } from './auditService.js';
import { listarHallazgos } from './findingService.js';

// Informes (componente 35) y analítica académica institucional (componente 37).
// Solo agregados: con menos de MINIMO estudiantes un dato se oculta para no identificar a nadie.
export const MINIMO = 3;
const promedio = (lista) => (lista.length ? Math.round(lista.reduce((suma, valor) => suma + valor, 0) / lista.length) : null);

async function estudiantesDelGrupo(user, groupId) {
  if (!groupId) return null;
  const grupo = await StudentGroup.findOne({ where: { id: groupId, institutionId: user.institutionId } });
  if (!grupo) throw invalid('El grupo no existe en tu institución.');
  return new Set((await StudentGroupMember.findAll({ where: { groupId: grupo.id }, attributes: ['userId'], raw: true })).map((m) => m.userId));
}

export async function analiticaInstitucional(user, { groupId } = {}) {
  if (!['institution_admin', 'auditor'].includes(user.role)) throw forbidden();
  const delGrupo = await estudiantesDelGrupo(user, groupId);
  const cursos = await Course.findAll({ where: { institutionId: user.institutionId, status: 'published', audience: 'internal' }, attributes: ['id', 'code', 'title'], order: [['title', 'ASC']] });
  const filas = [];
  for (const curso of cursos) {
    let ids = (await Enrollment.findAll({ where: { courseId: curso.id, status: 'active' }, attributes: ['studentId'], raw: true })).map((e) => e.studentId);
    if (delGrupo) ids = ids.filter((idEstudiante) => delGrupo.has(idEstudiante));
    const base = { course: { id: curso.id, code: curso.code, title: curso.title }, students: ids.length };
    if (ids.length < MINIMO) {
      filas.push({ ...base, suppressed: ids.length > 0, completionPct: null, averageScore: null, attendanceRate: null });
      continue;
    }
    const lecciones = (await Lesson.findAll({ where: { courseId: curso.id, status: 'published' }, attributes: ['id'], raw: true })).map((l) => l.id);
    const completadas = lecciones.length ? await LessonProgress.findAll({ where: { lessonId: lecciones, studentId: ids }, attributes: ['studentId'], raw: true }) : [];
    const porEstudiante = new Map();
    for (const fila of completadas) porEstudiante.set(fila.studentId, (porEstudiante.get(fila.studentId) || 0) + 1);
    const avance = lecciones.length ? promedio(ids.map((idEstudiante) => ((porEstudiante.get(idEstudiante) || 0) / lecciones.length) * 100)) : null;

    const evaluaciones = (await Assessment.findAll({ where: { courseId: curso.id }, attributes: ['id'], raw: true })).map((a) => a.id);
    const intentos = evaluaciones.length ? await AssessmentAttempt.findAll({ where: { assessmentId: evaluaciones, studentId: ids, status: 'submitted', scorePct: { [Op.ne]: null } }, attributes: ['scorePct'], raw: true }) : [];
    const asistencia = await AttendanceRecord.findAll({ where: { courseId: curso.id, studentId: ids }, attributes: ['status'], raw: true });
    filas.push({
      ...base,
      suppressed: false,
      completionPct: avance,
      averageScore: promedio(intentos.map((i) => Number(i.scorePct))),
      attendanceRate: asistencia.length ? Math.round((asistencia.filter((a) => a.status !== 'absent').length / asistencia.length) * 100) : null,
    });
  }
  const visibles = filas.filter((f) => !f.suppressed && f.students >= MINIMO);
  return {
    minimumGroupSize: MINIMO,
    summary: {
      courses: filas.length,
      completionPct: promedio(visibles.map((f) => f.completionPct).filter((v) => v !== null)),
      averageScore: promedio(visibles.map((f) => f.averageScore).filter((v) => v !== null)),
      attendanceRate: promedio(visibles.map((f) => f.attendanceRate).filter((v) => v !== null)),
    },
    courses: filas,
  };
}

// ---------- Catálogo de informes por rol ----------
const INFORMES = [
  { key: 'academic', title: 'Analítica académica por curso', description: 'Avance, calificación promedio y asistencia, solo en agregado.', roles: ['institution_admin', 'auditor'] },
  { key: 'audit', title: 'Bitácora de actividad', description: 'Acciones sensibles con fecha, persona, recurso y resultado.', roles: ['institution_admin', 'auditor', 'platform_admin'] },
  { key: 'findings', title: 'Hallazgos de auditoría', description: 'Hallazgos con su alcance, estado y respuesta.', roles: ['institution_admin', 'auditor'] },
  { key: 'support', title: 'Solicitudes de soporte', description: 'Bandeja de soporte con estado, prioridad y responsable.', roles: ['institution_admin', 'platform_admin'] },
];

export function informesDisponibles(user) {
  return INFORMES.filter((i) => i.roles.includes(user.role)).map((i) => ({ key: i.key, title: i.title, description: i.description, href: `/api/v1/reports/${i.key}.csv` }));
}

// Genera el CSV pedido, siempre con celdas protegidas contra fórmulas.
export async function informeCsv(user, key, filtros = {}) {
  const informe = INFORMES.find((i) => i.key === key);
  if (!informe || !informe.roles.includes(user.role)) throw forbidden('No tienes acceso a este informe.');
  if (key === 'academic') {
    const { courses } = await analiticaInstitucional(user, filtros);
    return aCsv(['Código', 'Curso', 'Estudiantes', 'Avance promedio (%)', 'Calificación promedio (%)', 'Asistencia (%)', 'Observación'],
      courses.map((c) => [c.course.code, c.course.title, c.students, c.completionPct ?? '', c.averageScore ?? '', c.attendanceRate ?? '', c.suppressed ? `Oculto: menos de ${MINIMO} estudiantes` : '']));
  }
  if (key === 'audit') {
    const { data } = await listAudit(user, { page: 1, limit: 5000, offset: 0 }, filtros);
    return aCsv(['Fecha', 'Persona', 'Acción', 'Recurso', 'Id del recurso', 'Resultado'],
      data.map((r) => [new Date(r.createdAt).toISOString(), r.actor?.displayName || 'Sistema', r.action, r.resourceType, r.resourceId ?? '', resultadoDe(r.action, r.metadata) === 'failure' ? 'Fallido' : 'Correcto']));
  }
  if (key === 'findings') {
    const hallazgos = await listarHallazgos(user);
    return aCsv(['Fecha', 'Título', 'Gravedad', 'Estado', 'Alcance', 'Referencia', 'Auditoría', 'Respuesta'],
      hallazgos.map((h) => [new Date(h.createdAt).toISOString(), h.title, h.severity, h.status, h.scopeType, h.scopeRef ?? '', h.auditor?.displayName ?? '', h.response ?? '']));
  }
  // Soporte: la dirección ve su institución; la plataforma, todo.
  const where = user.role === 'platform_admin' ? {} : { institutionId: user.institutionId };
  const tickets = await SupportTicket.findAll({
    where, order: [['id', 'DESC']], limit: 5000,
    include: [{ model: User, as: 'requester', attributes: ['displayName'] }, { model: User, as: 'assignee', attributes: ['displayName'] }, { model: Institution, as: 'institution', attributes: ['name'] }],
  });
  return aCsv(['Número', 'Fecha', 'Institución', 'Asunto', 'Categoría', 'Prioridad', 'Estado', 'Escalada', 'Solicitante', 'Responsable', 'Resuelta'],
    tickets.map((t) => [t.id, t.createdAt, t.institution?.name ?? '—', t.subject, t.category, t.priority, t.status, t.escalated ? 'Sí' : 'No', t.requester?.displayName ?? '', t.assignee?.displayName ?? '', t.resolvedAt ?? '']));
}
