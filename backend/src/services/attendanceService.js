import path from 'node:path';
import { Op } from 'sequelize';
import {
  AttendanceJustification, AttendanceRecord, ClassSession, Course, CourseTeacher, Enrollment, Institution, SessionAttendance, User, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { addDays, appTimeZone, clock, dayKey } from '../utils/clock.js';
import { matchesSignature } from '../utils/fileSignature.js';
import { getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { discardUpload, listStored, persistUpload, readStored, removeStored } from './fileStore.js';
import { enqueueNotification } from './notificationService.js';

// Asistencia, tardías y justificaciones (Parte I).
// El pase de lista lo hace el docente; SessionAttendance (quién abrió el enlace) solo sugiere.
// Una justificación en revisión o aceptada hace que la ausencia o tardía deje de contar; si se rechaza, vuelve a contar.

const TOLERANCIA_MIN = Number(process.env.ATTENDANCE_LATE_TOLERANCE_MINUTES ?? 10);
const BOM = String.fromCharCode(0xfeff);
// La más reciente primero (a igual segundo, la de id mayor).
const recientes = (lista) => [...lista].sort((a, b) => (new Date(b.submittedAt) - new Date(a.submittedAt)) || (b.id - a.id));
const MAX_JUSTIFICACIONES = 2; // la original y un reenvío tras un rechazo

// Solo el docente asignado pasa lista y revisa justificaciones (la administración ve los totales, no los comprobantes).
async function accesoDocente(user, courseId) {
  const acceso = await getCourseAccess(user, courseId, { write: true });
  if (user.role !== 'teacher') throw forbidden('Solo el docente del curso pasa lista y revisa justificaciones.');
  return acceso;
}

// Estado que cuenta: la última justificación decide si la ausencia o tardía cuenta o no.
export function estadoEfectivo(registro, justificaciones = []) {
  if (registro.status === 'present') return 'present';
  const ultima = recientes(justificaciones)[0];
  if (ultima?.status === 'pending') return 'justified_pending';
  if (ultima?.status === 'accepted') return 'justified';
  return registro.status;
}

// Totales: las justificadas (aceptadas o en revisión) no cuentan como ausencia ni tardía.
export function resumir(registros) {
  const totales = { classes: 0, present: 0, late: 0, absent: 0, justified: 0, inReview: 0, rejected: 0, attendancePct: null };
  for (const registro of registros) {
    totales.classes += 1;
    const efectivo = registro.effectiveStatus;
    if (efectivo === 'present') totales.present += 1;
    else if (efectivo === 'late') totales.late += 1;
    else if (efectivo === 'absent') totales.absent += 1;
    else totales.justified += 1;
    if (efectivo === 'justified_pending') totales.inReview += 1;
    if (registro.justifications?.[0]?.status === 'rejected') totales.rejected += 1;
  }
  if (totales.classes) totales.attendancePct = Math.round(((totales.classes - totales.absent) / totales.classes) * 1000) / 10;
  return totales;
}

// Fecha límite para justificar: N días hábiles (lunes a viernes) después de la clase, hasta el final de ese día.
export function fechaLimite(classDate, dias) {
  let dia = classDate;
  let habiles = 0;
  while (habiles < dias) {
    dia = addDays(dia, 1);
    const semana = new Date(`${dia}T12:00:00Z`).getUTCDay();
    if (semana !== 0 && semana !== 6) habiles += 1;
  }
  return dia;
}

const justificacionDto = (fila, { conArchivo = true } = {}) => ({
  id: fila.id,
  reason: fila.reason,
  status: fila.status,
  submittedAt: fila.submittedAt,
  reviewedAt: fila.reviewedAt,
  reviewer: fila.reviewer ? fila.reviewer.displayName : null,
  rejectionReason: fila.rejectionReason,
  fileName: conArchivo && !fila.filePurgedAt ? fila.fileName : null,
  hasFile: Boolean(fila.storedName) && !fila.filePurgedAt,
});

function registroDto(fila, justificaciones, { plazo }) {
  const ordenadas = recientes(justificaciones);
  const efectivo = estadoEfectivo(fila, ordenadas);
  const ultima = ordenadas[0];
  const hoy = dayKey(clock.now(), appTimeZone());
  const limite = fila.status === 'present' ? null : fechaLimite(fila.classDate, plazo);
  const puede = fila.status !== 'present' && hoy <= limite && ordenadas.length < MAX_JUSTIFICACIONES && (!ultima || ultima.status === 'rejected');
  return {
    id: fila.id,
    classDate: fila.classDate,
    session: fila.session ? { id: fila.session.id, title: fila.session.title, startsAt: fila.session.startsAt } : null,
    studentId: fila.studentId,
    studentName: fila.student?.displayName ?? null,
    status: fila.status,
    lateMinutes: fila.lateMinutes,
    note: fila.note,
    effectiveStatus: efectivo,
    recordedAt: fila.createdAt,
    updatedAt: fila.updatedAt,
    justificationDeadline: limite,
    canJustify: puede,
    justifications: ordenadas.map((item) => justificacionDto(item)),
  };
}

async function diasDePlazo(institutionId) {
  const institucion = await Institution.findByPk(institutionId, { attributes: ['justificationDays'] });
  return institucion?.justificationDays ?? 5;
}

async function cargarRegistros(where) {
  return AttendanceRecord.findAll({
    where,
    include: [
      { model: AttendanceJustification, as: 'justifications', include: [{ model: User, as: 'reviewer', attributes: ['id', 'displayName'] }] },
      { model: User, as: 'student', attributes: ['id', 'displayName'] },
      { model: ClassSession, as: 'session', attributes: ['id', 'title', 'startsAt'] },
    ],
    order: [['classDate', 'DESC'], ['id', 'DESC']],
  });
}

// Clase a la que corresponde el pase de lista: una clase programada o una fecha del curso.
async function resolverClase(course, { sessionId, date }) {
  if (sessionId) {
    const sesion = await ClassSession.findOne({ where: { id: sessionId, courseId: course.id } });
    if (!sesion) throw notFound('Clase no encontrada.');
    return { sesion, rollKey: `s:${sesion.id}`, classDate: dayKey(sesion.startsAt, appTimeZone()) };
  }
  if (!date) throw invalid('Elige una clase o una fecha.');
  return { sesion: null, rollKey: `d:${date}`, classDate: date };
}

// Lista para pasar asistencia, con lo ya guardado y la sugerencia desde el enlace de la clase.
export async function getRoll(user, courseId, filtros) {
  const { course } = await accesoDocente(user, courseId);
  const { sesion, rollKey, classDate } = await resolverClase(course, filtros);
  const matriculas = await Enrollment.findAll({
    where: { courseId: course.id, status: 'active' },
    include: [{ model: User, as: 'student', attributes: ['id', 'displayName'] }],
  });
  const registros = await AttendanceRecord.findAll({ where: { courseId: course.id, rollKey } });
  const porEstudiante = new Map(registros.map((fila) => [fila.studentId, fila]));
  const entradas = sesion ? await SessionAttendance.findAll({ where: { sessionId: sesion.id } }) : [];
  const entro = new Map(entradas.map((fila) => [fila.studentId, fila.joinedAt]));
  const estudiantes = matriculas
    .map((matricula) => matricula.student)
    .filter(Boolean)
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'))
    .map((estudiante) => {
      const registro = porEstudiante.get(estudiante.id);
      let sugerencia = null;
      if (sesion) {
        const momento = entro.get(estudiante.id);
        if (!momento) sugerencia = { status: 'absent' };
        else {
          const atraso = Math.round((new Date(momento) - new Date(sesion.startsAt)) / 60000);
          sugerencia = atraso <= TOLERANCIA_MIN ? { status: 'present' } : { status: 'late', lateMinutes: atraso };
        }
      }
      return {
        id: estudiante.id, displayName: estudiante.displayName, suggestion: sugerencia,
        record: registro ? { status: registro.status, lateMinutes: registro.lateMinutes, note: registro.note, updatedAt: registro.updatedAt } : null,
      };
    });
  const ultima = registros.reduce((max, fila) => (!max || fila.updatedAt > max ? fila.updatedAt : max), null);
  return {
    classDate, rollKey, session: sesion ? { id: sesion.id, title: sesion.title, startsAt: sesion.startsAt } : null,
    takenAt: registros.length ? registros.reduce((min, fila) => (fila.createdAt < min ? fila.createdAt : min), registros[0].createdAt) : null,
    updatedAt: ultima, students: estudiantes, toleranceMinutes: TOLERANCIA_MIN,
  };
}

// Guarda el pase de lista (o lo corrige). Cada cambio queda auditado con el estado anterior.
export async function saveRoll(user, courseId, { sessionId, date, entries }) {
  const { course } = await accesoDocente(user, courseId);
  const { sesion, rollKey, classDate } = await resolverClase(course, { sessionId, date });
  const ids = entries.map((entrada) => entrada.studentId);
  if (new Set(ids).size !== ids.length) throw invalid('Hay más de un registro para el mismo estudiante.');
  await sequelize.transaction(async (transaction) => {
    const matriculados = await Enrollment.count({ where: { courseId: course.id, status: 'active', studentId: ids }, transaction });
    if (matriculados !== ids.length) throw invalid('Uno de los registros es de alguien que no está matriculado en el curso.');
    const previos = new Map((await AttendanceRecord.findAll({ where: { courseId: course.id, rollKey, studentId: ids }, transaction, lock: transaction.LOCK.UPDATE })).map((fila) => [fila.studentId, fila]));
    for (const entrada of entries) {
      const datos = { status: entrada.status, lateMinutes: entrada.status === 'late' ? entrada.lateMinutes ?? null : null, note: entrada.note || null };
      const previo = previos.get(entrada.studentId);
      if (previo) {
        if (previo.status === datos.status && previo.lateMinutes === datos.lateMinutes && (previo.note || null) === datos.note) continue;
        const antes = { status: previo.status, lateMinutes: previo.lateMinutes };
        await previo.update({ ...datos, recordedBy: user.id }, { transaction });
        await recordAudit({ actor: user, action: 'attendance.updated', resourceType: 'attendance_record', resourceId: previo.id, metadata: { studentId: entrada.studentId, from: antes, to: { status: datos.status, lateMinutes: datos.lateMinutes } }, transaction });
      } else {
        const creado = await AttendanceRecord.create({
          institutionId: course.institutionId, courseId: course.id, sessionId: sesion?.id ?? null, rollKey, classDate, studentId: entrada.studentId, ...datos, recordedBy: user.id,
        }, { transaction });
        await recordAudit({ actor: user, action: 'attendance.recorded', resourceType: 'attendance_record', resourceId: creado.id, metadata: { studentId: entrada.studentId, status: datos.status }, transaction });
      }
    }
  });
  return getRoll(user, courseId, { sessionId, date });
}

// Registros del curso: el docente y la administración ven a todos (con filtros); el estudiante solo los suyos.
export async function listAttendance(user, courseId, { from, to, studentId } = {}) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  const where = { courseId: course.id };
  if (!canEdit) where.studentId = user.id;
  else if (studentId) where.studentId = studentId;
  if (from || to) where.classDate = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  const plazo = await diasDePlazo(course.institutionId);
  const registros = (await cargarRegistros(where)).map((fila) => registroDto(fila, fila.justifications, { plazo }));
  if (!canEdit) return { records: registros, summary: resumir(registros), justificationDays: plazo };
  const porEstudiante = new Map();
  for (const registro of registros) {
    const lista = porEstudiante.get(registro.studentId) || { studentId: registro.studentId, studentName: registro.studentName, records: [] };
    lista.records.push(registro);
    porEstudiante.set(registro.studentId, lista);
  }
  const students = [...porEstudiante.values()]
    .map((item) => ({ studentId: item.studentId, studentName: item.studentName, summary: resumir(item.records) }))
    .sort((a, b) => a.studentName.localeCompare(b.studentName, 'es'));
  return { students, records: registros, justificationDays: plazo };
}

// El estudiante justifica una ausencia o tardía propia: deja de contar de inmediato («Justificada, en revisión»).
export async function submitJustification(user, recordId, { reason, file }) {
  let guardado = false;
  try {
    if (user.role !== 'student') throw forbidden('Solo el estudiante justifica su propia asistencia.');
    const registro = recordId ? await AttendanceRecord.findByPk(recordId, { include: [{ model: AttendanceJustification, as: 'justifications' }] }) : null;
    // Un registro ajeno se trata como inexistente.
    if (!registro || registro.studentId !== user.id) throw notFound('Registro de asistencia no encontrado.');
    await getCourseAccess(user, registro.courseId);
    if (registro.status === 'present') throw conflict('NOTHING_TO_JUSTIFY', 'Esta clase está registrada como asistencia: no hay nada que justificar.');
    const motivo = String(reason || '').trim();
    if (motivo.length < 5 || motivo.length > 500) throw invalid('Escribe un motivo breve (de 5 a 500 caracteres).');
    if (!file) throw invalid('Adjunta el comprobante (PDF, PNG o JPG de hasta 5 MB).');
    const extension = path.extname(file.originalname).toLowerCase();
    if (!(await matchesSignature(file.path, extension))) throw invalid('El archivo no corresponde a su tipo. Sube un PDF o una imagen real.');
    const plazo = await diasDePlazo(registro.institutionId);
    const limite = fechaLimite(registro.classDate, plazo);
    if (dayKey(clock.now(), appTimeZone()) > limite) throw conflict('JUSTIFICATION_LATE', `El plazo para justificar venció el ${limite}.`);
    const previas = recientes(registro.justifications);
    if (previas[0] && previas[0].status !== 'rejected') throw conflict('JUSTIFICATION_EXISTS', 'Esta clase ya tiene una justificación en revisión o aceptada.');
    if (previas.length >= MAX_JUSTIFICACIONES) throw conflict('JUSTIFICATION_LIMIT', 'Ya usaste el reenvío permitido después del rechazo.');

    await persistUpload('proofs', file.filename);
    const creada = await sequelize.transaction(async (transaction) => {
      const fila = await AttendanceJustification.create({
        recordId: registro.id, courseId: registro.courseId, studentId: user.id, reason: motivo,
        fileName: path.basename(file.originalname).slice(0, 200), storedName: file.filename, mimeType: file.mimetype, sizeBytes: file.size, submittedAt: clock.now(),
      }, { transaction });
      await recordAudit({ actor: user, action: 'attendance.justification_submitted', resourceType: 'attendance_justification', resourceId: fila.id, metadata: { recordId: registro.id, resubmission: previas.length > 0 }, transaction });
      return fila;
    });
    guardado = true;
    return justificacionDto(creada);
  } finally {
    if (!guardado && file?.filename) await discardUpload('proofs', file.filename);
  }
}

// Bandeja del docente con filtros por estado, estudiante y fechas de la clase.
export async function listJustifications(user, courseId, { status, studentId, from, to } = {}) {
  const { course } = await accesoDocente(user, courseId);
  const where = { courseId: course.id };
  if (status) where.status = status;
  if (studentId) where.studentId = studentId;
  const filas = await AttendanceJustification.findAll({
    where,
    include: [
      { model: AttendanceRecord, as: 'record', where: from || to ? { classDate: { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) } } : undefined, include: [{ model: ClassSession, as: 'session', attributes: ['id', 'title', 'startsAt'] }] },
      { model: User, as: 'student', attributes: ['id', 'displayName'] },
      { model: User, as: 'reviewer', attributes: ['id', 'displayName'] },
    ],
    order: [['submittedAt', 'DESC']],
    limit: 500,
  });
  return filas.map((fila) => ({
    ...justificacionDto(fila),
    studentId: fila.studentId,
    studentName: fila.student?.displayName ?? null,
    record: { id: fila.record.id, classDate: fila.record.classDate, status: fila.record.status, lateMinutes: fila.record.lateMinutes, session: fila.record.session ? { id: fila.record.session.id, title: fila.record.session.title } : null },
  }));
}

// Aceptar es definitivo; rechazar exige motivo y la ausencia vuelve a contar. El motivo se ve en MENTOR, no en el correo.
export async function reviewJustification(user, justificationId, { decision, reason }) {
  const fila = justificationId ? await AttendanceJustification.findByPk(justificationId) : null;
  if (!fila) throw notFound('Justificación no encontrada.');
  await accesoDocente(user, fila.courseId);
  if (fila.status !== 'pending') throw conflict('ALREADY_REVIEWED', fila.status === 'accepted' ? 'La justificación ya fue aceptada y es definitiva.' : 'La justificación ya fue rechazada.');
  const motivo = String(reason || '').trim();
  if (decision === 'reject' && (motivo.length < 5 || motivo.length > 500)) throw invalid('Explica el motivo del rechazo (de 5 a 500 caracteres).');
  await sequelize.transaction(async (transaction) => {
    await fila.update({
      status: decision === 'accept' ? 'accepted' : 'rejected', reviewedAt: clock.now(), reviewedBy: user.id, rejectionReason: decision === 'reject' ? motivo : null,
    }, { transaction });
    await recordAudit({ actor: user, action: `attendance.justification_${decision === 'accept' ? 'accepted' : 'rejected'}`, resourceType: 'attendance_justification', resourceId: fila.id, metadata: { studentId: fila.studentId }, transaction });
    await enqueueNotification({
      courseId: fila.courseId, category: 'classes', event: 'attendance.reviewed', itemType: 'attendance', itemId: fila.id, title: 'tu justificación de asistencia',
      linkPath: `/estudiante/cursos/${fila.courseId}?seccion=asistencia`, recipients: [fila.studentId], version: fila.status, transaction,
    });
  });
  return justificacionDto(await AttendanceJustification.findByPk(fila.id, { include: [{ model: User, as: 'reviewer', attributes: ['id', 'displayName'] }] }));
}

// Comprobante: solo el estudiante dueño y el docente del curso (dato sensible).
export async function readProof(user, justificationId) {
  const fila = justificationId ? await AttendanceJustification.findByPk(justificationId) : null;
  if (!fila || !fila.storedName || fila.filePurgedAt) throw notFound('Comprobante no encontrado.');
  if (user.role === 'student') {
    if (fila.studentId !== user.id) throw notFound('Comprobante no encontrado.');
  } else {
    const course = await Course.findByPk(fila.courseId, { attributes: ['institutionId'] });
    const asignado = user.role === 'teacher' && course?.institutionId === user.institutionId
      && await CourseTeacher.findOne({ where: { courseId: fila.courseId, userId: user.id } });
    if (!asignado) throw notFound('Comprobante no encontrado.');
  }
  return { buffer: await readStored('proofs', fila.storedName), fileName: fila.fileName, mimeType: fila.mimeType };
}

// CSV con el detalle de cada clase (para el docente o la administración).
export async function exportCsv(user, courseId, filtros) {
  const { records } = await listAttendance(user, courseId, filtros);
  const { canEdit } = await getCourseAccess(user, courseId);
  if (!canEdit) throw forbidden();
  const ESTADO = { present: 'Asistencia', late: 'Tardía', absent: 'Ausencia', justified: 'Justificada', justified_pending: 'Justificada, en revisión' };
  const JUST = { pending: 'En revisión', accepted: 'Aceptada', rejected: 'Rechazada' };
  // Comillas dobles y protección contra fórmulas al abrir el CSV en una hoja de cálculo.
  const celda = (valor) => {
    let texto = valor === null || valor === undefined ? '' : String(valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return `"${texto.replace(/"/g, '""')}"`;
  };
  const filas = [['Estudiante', 'Fecha de la clase', 'Clase', 'Estado registrado', 'Minutos de atraso', 'Estado que cuenta', 'Justificación', 'Enviada', 'Revisada', 'Motivo del rechazo']];
  for (const registro of records) {
    const ultima = registro.justifications[0];
    filas.push([
      registro.studentName, registro.classDate, registro.session?.title || '', ESTADO[registro.status], registro.lateMinutes ?? '', ESTADO[registro.effectiveStatus],
      ultima ? JUST[ultima.status] : '', ultima?.submittedAt ? new Date(ultima.submittedAt).toISOString() : '', ultima?.reviewedAt ? new Date(ultima.reviewedAt).toISOString() : '', ultima?.rejectionReason || '',
    ]);
  }
  // Marca BOM: Excel abre el CSV en UTF-8 con tildes correctas.
  return `${BOM}${filas.map((fila) => fila.map(celda).join(',')).join('\r\n')}\r\n`;
}

// Retención: los comprobantes se borran N días después de revisarse y los archivos huérfanos tras una hora.
export async function purgeProofs({ keepDays = Number(process.env.ATTENDANCE_PROOF_KEEP_DAYS ?? 180) } = {}) {
  const limite = new Date(clock.now().getTime() - keepDays * 86400000);
  const vencidas = await AttendanceJustification.findAll({ where: { storedName: { [Op.ne]: null }, filePurgedAt: null, reviewedAt: { [Op.lt]: limite } }, limit: 500 });
  for (const fila of vencidas) {
    await removeStored('proofs', fila.storedName).catch(() => {});
    await fila.update({ storedName: null, filePurgedAt: clock.now() });
  }
  let huerfanos = 0;
  const guardados = await listStored('proofs').catch(() => []);
  if (guardados.length) {
    const usados = new Set((await AttendanceJustification.findAll({ where: { storedName: guardados.map((item) => item.name) }, attributes: ['storedName'], raw: true })).map((fila) => fila.storedName));
    for (const { name, createdMs } of guardados) {
      if (usados.has(name) || Date.now() - createdMs < 3600000) continue;
      await removeStored('proofs', name).then(() => { huerfanos += 1; }).catch(() => {});
    }
  }
  return vencidas.length + huerfanos;
}

// Plazo para justificar de la institución (lo define su administración).
export async function getSettings(user) {
  return { justificationDays: await diasDePlazo(user.institutionId) };
}

export async function updateSettings(user, { justificationDays }) {
  const institucion = await Institution.findByPk(user.institutionId);
  if (!institucion) throw notFound('Institución no encontrada.');
  const antes = institucion.justificationDays;
  await institucion.update({ justificationDays });
  await recordAudit({ actor: user, action: 'attendance.settings_changed', resourceType: 'institution', resourceId: institucion.id, metadata: { from: antes, to: justificationDays } });
  return { justificationDays };
}
