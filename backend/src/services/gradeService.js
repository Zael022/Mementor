import {
  Assessment, AssessmentAttempt, Assignment, AssignmentSubmission, ClassWorkGrade, ClassWorkItem, Course, CourseGradeClosure, CourseGradePolicy, CourseGradeSnapshot, Enrollment, Institution, User, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { calculateCourseGrade } from '../utils/gradeCalculation.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { bonusTotals, readPolicy } from './bonusService.js';
import { streaksFor } from './streakService.js';

// Escala de la nota final.
export const GRADE_SCALE = 10;

const round2 = (value) => Math.round(value * 100) / 100;
const average = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

// Porcentaje de evaluaciones: mejor intento; una evaluación cerrada sin intentos cuenta 0 y una abierta sin intentos aún no cuenta.
function assessmentScores(assessments, attempts, studentId) {
  const counted = [];
  for (const assessment of assessments) {
    const mine = attempts.filter((attempt) => attempt.assessmentId === assessment.id && attempt.studentId === studentId);
    if (mine.length) counted.push(Math.max(...mine.map((attempt) => Number(attempt.finalScorePct ?? attempt.scorePct))));
    else if (assessment.status === 'closed') counted.push(0);
  }
  return counted;
}

// Porcentaje de tareas: las calificadas cuentan; una vencida sin entrega cuenta 0; las pendientes de calificar no cuentan.
function assignmentScores(assignments, submissions, studentId, now, exact = false) {
  const counted = [];
  for (const assignment of assignments) {
    const submission = submissions.find((item) => item.assignmentId === assignment.id && item.studentId === studentId);
    // Defensa adicional: una entrega nunca vale más del 100 %.
    if (submission && submission.gradePoints !== null) counted.push(exact
      ? { points: String(Math.min(Number(submission.gradePoints), assignment.maxPoints)), maxPoints: String(assignment.maxPoints) }
      : Math.min(100, (submission.gradePoints / assignment.maxPoints) * 100));
    else if (!submission && assignment.dueAt && assignment.dueAt < now) counted.push(0);
  }
  return counted;
}

// Porcentaje de trabajo en clase: solo cuentan las actividades que el docente ya calificó a ese estudiante.
function classWorkScores(items, grades, studentId, exact = false) {
  const counted = [];
  for (const item of items) {
    const grade = grades.find((row) => row.itemId === item.id && row.studentId === studentId);
    if (grade) counted.push(exact
      ? { points: String(Math.min(Number(grade.points), item.maxPoints)), maxPoints: String(item.maxPoints) }
      : Math.min(100, (Number(grade.points) / item.maxPoints) * 100));
  }
  return counted;
}

// Combina los promedios con sus pesos; si una parte aún no tiene nada que contar, su peso se reparte entre las demás.
export function combine({ assessmentsPct, assignmentsPct, classworkPct = null, policy, bonus }) {
  const parts = [
    { pct: assessmentsPct, weight: policy.assessmentsWeight },
    { pct: assignmentsPct, weight: policy.assignmentsWeight },
    { pct: classworkPct, weight: policy.classworkWeight ?? 0 },
  ].filter((part) => part.pct !== null && part.weight > 0);
  const weights = parts.reduce((sum, part) => sum + part.weight, 0);
  const basePct = weights ? parts.reduce((sum, part) => sum + part.pct * part.weight, 0) / weights : null;
  const bonusEarned = round2(bonus.quiz + bonus.streak);
  const bonusApplied = round2(Math.min(policy.bonusCap, bonusEarned));
  const base = basePct === null ? null : round2((basePct / 100) * GRADE_SCALE);
  const final = base === null ? null : round2(Math.min(GRADE_SCALE, base + bonusApplied));
  return { basePct: basePct === null ? null : round2(basePct), base, bonusEarned, bonusApplied, final };
}

async function gradesFor(course, studentIds, { transaction, forceNew = false } = {}) {
  const courseId = course.id;
  const policy = await readPolicy(courseId, { transaction });
  const institution = await Institution.findByPk(course.institutionId, { transaction });
  const rounding = { scale: institution.gradeScale, rounding: institution.gradeRounding, passingPct: Number(institution.gradePassingPct) };
  const assessments = await Assessment.findAll({ where: { courseId, status: ['published', 'closed'] }, attributes: ['id', 'status'], transaction });
  const attempts = assessments.length && studentIds.length
    ? await AssessmentAttempt.findAll({
      where: { assessmentId: assessments.map((item) => item.id), studentId: studentIds, status: 'submitted' },
      attributes: ['assessmentId', 'studentId', 'scorePct', 'finalScorePct'], transaction,
    })
    : [];
  const assignments = await Assignment.findAll({ where: { courseId, status: 'published' }, attributes: ['id', 'dueAt', 'maxPoints'], transaction });
  const submissions = assignments.length && studentIds.length
    ? await AssignmentSubmission.findAll({
      where: { assignmentId: assignments.map((item) => item.id), studentId: studentIds },
      attributes: ['assignmentId', 'studentId', 'gradePoints'], transaction,
    })
    : [];
  const classItems = await ClassWorkItem.findAll({ where: { courseId }, attributes: ['id', 'maxPoints'], transaction });
  const classGrades = classItems.length && studentIds.length
    ? await ClassWorkGrade.findAll({ where: { itemId: classItems.map((item) => item.id), studentId: studentIds }, attributes: ['itemId', 'studentId', 'points'], transaction })
    : [];
  const bonuses = await bonusTotals(courseId, studentIds, { transaction });
  const streaks = await streaksFor(courseId, studentIds, { transaction });
  const now = clock.now();

  return {
    policy: { ...policy, ...rounding },
    grades: new Map(studentIds.map((studentId) => {
      const fromAssessments = assessmentScores(assessments, attempts, studentId);
      const fromAssignments = assignmentScores(assignments, submissions, studentId, now);
      const fromClassWork = classWorkScores(classItems, classGrades, studentId);
      const bonus = bonuses.get(studentId);
      const totals = combine({
        assessmentsPct: average(fromAssessments), assignmentsPct: average(fromAssignments), classworkPct: average(fromClassWork), policy, bonus,
      });
      const exact = calculateCourseGrade({
        components: [
          { scores: fromAssessments, weight: policy.assessmentsWeight },
          { scores: assignmentScores(assignments, submissions, studentId, now, true), weight: policy.assignmentsWeight },
          { scores: classWorkScores(classItems, classGrades, studentId, true), weight: policy.classworkWeight },
        ],
        bonuses: [bonus.quiz.toFixed(2), bonus.streak.toFixed(2)], bonusCap: String(policy.bonusCap), scale: rounding.scale,
        step: rounding.rounding === 'half' ? '0.5' : rounding.scale === 100 ? '1' : '0.1',
        passingScore: (rounding.passingPct * rounding.scale / 100).toFixed(4),
      });
      const active = (course.status !== 'archived' && !course.gradeLegacyLocked) || forceNew;
      const factor = rounding.scale / 10;
      return [studentId, {
        ...totals,
        ...(active ? {
          base: totals.base === null ? null : round2(totals.base * factor),
          bonusEarned: round2(totals.bonusEarned * factor),
          bonusApplied: round2(totals.bonusApplied * factor),
          final: exact.rounded, finalUnrounded: exact.unrounded, finalUnroundedDetail: exact.unroundedDetail, passed: exact.passed,
        } : {}),
        assessmentsPct: fromAssessments.length ? round2(average(fromAssessments)) : null,
        assessmentsCounted: fromAssessments.length,
        assignmentsPct: fromAssignments.length ? round2(average(fromAssignments)) : null,
        assignmentsCounted: fromAssignments.length,
        classworkPct: fromClassWork.length ? round2(average(fromClassWork)) : null,
        classworkCounted: fromClassWork.length,
        quizBonus: round2(bonus.quiz * (active ? factor : 1)),
        perfectQuizzes: bonus.quizCount,
        streakBonus: round2(bonus.streak * (active ? factor : 1)),
        streakDaysEarned: bonus.streakDays,
        streak: streaks.get(studentId),
      }];
    })),
  };
}

const policyDto = (policy) => ({
  assessmentsWeight: policy.assessmentsWeight,
  assignmentsWeight: policy.assignmentsWeight,
  classworkWeight: policy.classworkWeight,
  quizBonus: policy.quizBonus,
  streakDayBonus: policy.streakDayBonus,
  bonusCap: policy.bonusCap,
  scale: policy.scale ?? GRADE_SCALE,
  gradeRounding: policy.rounding,
  gradePassingPct: policy.passingPct,
});

// Nota del estudiante en un curso, con su desglose.
export async function getMyGrade(user, courseId) {
  if (!esAlumno(user)) throw forbidden();
  const { course } = await getCourseAccess(user, courseId);
  const closed = await CourseGradeClosure.findByPk(course.id);
  if (closed) {
    const snapshot = await CourseGradeSnapshot.findOne({ where: { courseId: course.id, studentId: user.id } });
    if (!snapshot) throw conflict('GRADE_CLOSED', 'La nota del curso ya fue cerrada y no incluye esta matrícula.');
    return { policy: closed.policyJson, grade: snapshot.gradeJson, closed: true };
  }
  const { policy, grades } = await gradesFor(course, [user.id]);
  return { policy: policyDto(course.gradeLegacyLocked ? { ...policy, scale: GRADE_SCALE } : policy), grade: grades.get(user.id) };
}

// Notas de todos los estudiantes activos del curso, para el docente.
export async function getCourseGrades(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const closed = await CourseGradeClosure.findByPk(course.id);
  if (closed) {
    const snapshots = await CourseGradeSnapshot.findAll({ where: { courseId: course.id } });
    const users = await User.findAll({ where: { id: snapshots.map((row) => row.studentId) }, attributes: ['id', 'displayName', 'email'], order: [['displayName', 'ASC']] });
    return { policy: closed.policyJson, closed: true, students: users.map((student) => ({
      studentId: student.id, displayName: student.displayName, email: student.email,
      ...snapshots.find((row) => Number(row.studentId) === Number(student.id)).gradeJson,
    })) };
  }
  const enrollments = await Enrollment.findAll({
    where: { courseId: course.id, status: 'active' },
    include: [{ model: User, as: 'student', attributes: ['id', 'displayName', 'email'] }],
    order: [[{ model: User, as: 'student' }, 'displayName', 'ASC']],
  });
  const ids = enrollments.map((enrollment) => enrollment.studentId);
  const { policy, grades } = await gradesFor(course, ids);
  return {
    policy: { ...policyDto(course.status === 'archived' || course.gradeLegacyLocked ? { ...policy, scale: GRADE_SCALE } : policy), saved: policy.saved },
    students: enrollments.map((enrollment) => ({
      studentId: enrollment.studentId,
      displayName: enrollment.student.displayName,
      email: enrollment.student.email,
      ...grades.get(enrollment.studentId),
    })),
  };
}

export async function exportCourseGrades(user, courseId) {
  const { policy, students } = await getCourseGrades(user, courseId);
  const cell = (value) => {
    let text = value == null ? '' : String(value);
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [['Estudiante', 'Correo', 'Nota calculada', 'Nota redondeada', 'Escala', 'Resultado']];
  for (const row of students) rows.push([
    row.displayName, row.email, row.finalUnroundedDetail ?? row.final, row.final, policy.scale,
    row.passed === true ? 'Aprobado' : row.passed === false ? 'Reprobado' : '',
  ]);
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

// Cierra las notas con una instantánea consistente; recalcular exige motivo y queda auditado.
export async function closeCourseGrades(user, courseId, reason = null, { transaction: outerTransaction, automatic = false } = {}) {
  if (user.role !== 'institution_admin' && !(automatic && user.role === 'teacher')) throw forbidden();
  const close = async (transaction) => {
    const { course: authorized } = await getCourseAccess(user, courseId, { write: true, transaction });
    const course = await Course.findByPk(authorized.id, { transaction, lock: transaction.LOCK.UPDATE });
    const existing = await CourseGradeClosure.findByPk(course.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (automatic && (existing || course.gradeLegacyLocked)) return { closed: Boolean(existing) };
    if ((existing || course.status === 'archived' || course.gradeLegacyLocked) && !reason) throw invalid('Indica el motivo para recalcular las notas cerradas o archivadas.');
    const enrollments = await Enrollment.findAll({ where: { courseId: course.id, status: 'active' }, attributes: ['studentId'], transaction });
    const ids = enrollments.map((row) => row.studentId);
    const { policy, grades } = await gradesFor(course, ids, { transaction, forceNew: true });
    const currentPolicy = { ...policyDto(policy), saved: policy.saved };
    if (existing) {
      await CourseGradeSnapshot.destroy({ where: { courseId: course.id }, transaction });
      await existing.update({ policyJson: currentPolicy, closedBy: user.id, closedAt: clock.now() }, { transaction });
    } else {
      await CourseGradeClosure.create({ courseId: course.id, policyJson: currentPolicy, closedBy: user.id, closedAt: clock.now() }, { transaction });
    }
    await CourseGradeSnapshot.bulkCreate(ids.map((studentId) => ({ courseId: course.id, studentId, gradeJson: grades.get(studentId) })), { transaction });
    await recordAudit({ actor: user, action: existing ? 'grade.recalculated_closed' : 'grade.closed', resourceType: 'course', resourceId: course.id, metadata: { reason, count: ids.length, policy: currentPolicy }, transaction });
    return { closed: true, count: ids.length, policy: currentPolicy };
  };
  return outerTransaction ? close(outerTransaction) : sequelize.transaction(close);
}

// Guarda los pesos y el bono del curso; los tres pesos deben sumar 100.
export async function savePolicy(user, courseId, changes) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (changes.assessmentsWeight + changes.assignmentsWeight + changes.classworkWeight !== 100) {
    throw invalid('Los pesos de evaluaciones, tareas y trabajo en clase deben sumar 100.');
  }
  await sequelize.transaction(async (transaction) => {
    await CourseGradePolicy.upsert({ courseId: course.id, ...changes }, { transaction });
    await recordAudit({ actor: user, action: 'grade_policy.saved', resourceType: 'course', resourceId: course.id, metadata: changes, transaction });
  });
  return policyDto(await readPolicy(course.id));
}
