import { Op } from 'sequelize';
import { Course, CourseTeacher, Enrollment } from '../models/index.js';
import { forbidden, notFound } from '../utils/AppError.js';

// Quien cursa: el estudiante de una institución o el aprendiz público (Parte J2) en su curso del catálogo.
export const esAlumno = (user) => user?.role === 'student' || user?.role === 'learner';

// Verifica el acceso a un curso según rol, institución y relación con el curso.
export async function getCourseAccess(user, courseId, { write = false, transaction } = {}) {
  const course = courseId ? await Course.findByPk(courseId, { transaction }) : null;

  // Parte J2: el aprendiz público no tiene institución; solo entra a cursos públicos donde está matriculado.
  if (user.role === 'learner') {
    if (!course || course.audience !== 'public') throw notFound('Curso no encontrado.');
    if (write) throw forbidden();
    const enrollment = await Enrollment.findOne({ where: { courseId: course.id, studentId: user.id, status: 'active', source: 'catalog' }, transaction });
    if (!enrollment || course.status !== 'published') throw notFound('Curso no encontrado.');
    return { course, canEdit: false };
  }

  // Un curso de otra institución se trata como inexistente para no filtrar datos.
  if (!course || !user.institutionId || course.institutionId !== user.institutionId) {
    throw notFound('Curso no encontrado.');
  }

  if (user.role === 'institution_admin') return { course, canEdit: true };

  if (user.role === 'teacher') {
    const assigned = await CourseTeacher.findOne({ where: { courseId: course.id, userId: user.id }, transaction });
    if (!assigned) throw forbidden('No eres docente de este curso.');
    return { course, canEdit: true };
  }

  if (user.role === 'student') {
    if (write) throw forbidden();
    const enrollment = await Enrollment.findOne({ where: { courseId: course.id, studentId: user.id, status: 'active' }, transaction });
    if (!enrollment || course.status !== 'published') throw forbidden('No estás matriculado en este curso.');
    return { course, canEdit: false };
  }

  throw forbidden();
}

// Parte J2b: instituciones donde el aprendiz tiene una matrícula del catálogo activa (en un curso público publicado).
// Solo esas le abren su biblioteca y su «Sala del catálogo». Al terminar o salir del curso, se pierde el acceso.
export async function institucionesDelAprendiz(user) {
  if (user?.role !== 'learner') return [];
  const matriculas = await Enrollment.findAll({ where: { studentId: user.id, status: 'active', source: 'catalog' }, attributes: ['courseId'] });
  if (!matriculas.length) return [];
  const cursos = await Course.findAll({
    where: { id: { [Op.in]: matriculas.map((fila) => fila.courseId) }, audience: 'public', status: 'published' }, attributes: ['institutionId'],
  });
  return [...new Set(cursos.map((curso) => Number(curso.institutionId)))];
}

