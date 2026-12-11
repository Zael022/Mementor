// Enlace directo a cada elemento del curso según el rol; lo comparten la búsqueda y el calendario.
export function enlaceElemento({ type, id, courseId, lessonId }, rol) {
  if (rol === 'student') {
    const curso = `/estudiante/cursos/${courseId}`;
    switch (type) {
      case 'lesson': return `/estudiante/lecciones/${id}`;
      case 'assignment': return `/estudiante/tareas/${id}`;
      case 'assessment': return `/estudiante/evaluaciones/${id}`;
      case 'quiz': return `${curso}/quizzes/${id}`;
      case 'announcement': return `${curso}?seccion=novedades`;
      case 'material': case 'document': return lessonId ? `/estudiante/lecciones/${lessonId}` : `${curso}?seccion=trabajo&ver=materiales`;
      default: return `${curso}?seccion=trabajo&ver=clases`;
    }
  }
  // Quien aprende por su cuenta (catálogo) tiene su propia vista del curso.
  if (rol === 'learner') {
    const curso = `/aprendiz/cursos/${courseId}`;
    switch (type) {
      case 'lesson': return `/aprendiz/lecciones/${id}`;
      case 'assignment': return `/aprendiz/tareas/${id}`;
      case 'assessment': return `/aprendiz/evaluaciones/${id}`;
      case 'material': case 'document': return lessonId ? `/aprendiz/lecciones/${lessonId}` : curso;
      default: return curso;
    }
  }
  const base = `${rol === 'teacher' ? '/docente' : '/admin'}`;
  const curso = `${base}/cursos/${courseId}`;
  switch (type) {
    case 'lesson': return `${base}/lecciones/${id}`;
    case 'assignment': return `${curso}/tareas`;
    case 'assessment': return `${curso}/evaluaciones`;
    case 'quiz': return `${curso}/quizzes`;
    case 'announcement': return `${curso}/anuncios`;
    case 'material': case 'document': return lessonId ? `${base}/lecciones/${lessonId}` : `${curso}/contenidos`;
    default: return `${curso}/clases`;
  }
}
