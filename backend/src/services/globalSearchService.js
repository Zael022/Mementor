import { listCourses } from './courseService.js';
import { cargarElementos, normalizar, terminosDe } from './courseSearchService.js';

// Búsqueda global de la cabecera (componentes 07–08): cursos y contenido de los cursos a los que la persona ya tiene acceso.
// No abre permisos nuevos: la lista de cursos sale de listCourses (rol, institución y matrícula) y el contenido
// de cargarElementos, que ya oculta borradores a quien no gestiona. Solo se compara el título: es una búsqueda rápida;
// la búsqueda completa (texto y documentos) sigue dentro de cada curso.
const ROLES_CON_CURSOS = ['institution_admin', 'teacher', 'student', 'learner'];
const MAX_CURSOS_REVISADOS = 60;
const MAX_CURSOS = 6;
const MAX_ELEMENTOS = 12;

const coincide = (texto, terminos) => {
  const plano = normalizar(texto || '');
  return terminos.every((termino) => plano.includes(termino));
};

export async function searchEverything(user, { q }) {
  const terminos = terminosDe(q);
  if (!terminos.length || !ROLES_CON_CURSOS.includes(user.role)) return { courses: [], items: [] };

  const { data: cursos } = await listCourses(user, { page: 1, limit: MAX_CURSOS_REVISADOS, offset: 0 });
  const titulo = new Map(cursos.map((curso) => [curso.id, curso.title]));
  const courses = cursos
    .filter((curso) => coincide(`${curso.title} ${curso.code || ''}`, terminos))
    .slice(0, MAX_CURSOS)
    .map((curso) => ({ id: curso.id, title: curso.title, code: curso.code || null }));

  // Gestiona (ve borradores) quien enseña o administra la institución; la lista ya está acotada a sus cursos.
  const staff = ['teacher', 'institution_admin'].includes(user.role);
  const elementos = await cargarElementos(cursos.map((curso) => curso.id), { staff });
  const items = elementos
    .filter((item) => !item.cancelled && !item.archived && coincide(item.title, terminos))
    .sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0))
    .slice(0, MAX_ELEMENTOS)
    .map((item) => ({
      type: item.type, id: item.id, title: item.title, courseId: item.courseId, courseTitle: titulo.get(item.courseId),
      lessonId: item.lessonId ?? null, draft: Boolean(item.draft),
    }));
  return { courses, items };
}
