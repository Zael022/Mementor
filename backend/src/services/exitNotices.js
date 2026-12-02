import { AssessmentAttempt, AttemptExit, CourseTeacher } from '../models/index.js';
import { enqueueNotification } from './notificationService.js';

// Resumen para los docentes al cerrar una evaluación con el control activo (Parte F).
export async function avisarCierre(assessment, transaction) {
  if (assessment.exitMode === 'off') return 0;
  const conSalidas = await AttemptExit.count({
    where: { counted: true }, include: [{ model: AssessmentAttempt, as: 'attempt', where: { assessmentId: assessment.id }, attributes: [] }], transaction,
  });
  if (!conSalidas) return 0;
  const docentes = await CourseTeacher.findAll({ where: { courseId: assessment.courseId }, attributes: ['userId'], transaction });
  return enqueueNotification({
    courseId: assessment.courseId, category: 'grades', event: 'assessment.exit_summary', itemType: 'assessment', itemId: assessment.id,
    title: `${assessment.title}: ${conSalidas} ${conSalidas === 1 ? 'salida' : 'salidas'} de pestaña por revisar`, linkPath: `/docente/cursos/${assessment.courseId}/evaluaciones`,
    recipients: docentes.map((fila) => fila.userId), staff: true, transaction,
  });
}

