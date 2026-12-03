// Páginas generales donde Pausa puede pasear: inicio, cursos, el curso (con su mapa), Parejas, progreso,
// actividad y plan del estudiante, y el inicio y el curso de quien aprende por su cuenta.
// Nunca en pantallas de concentración: evaluaciones, resultados, quizzes, práctica diaria, lecciones,
// tareas, diagnóstico, el tutor, sus citas ni pagos.
// Archivo aparte y sin dependencias: lo usa Layout en la carga inicial.
const RUTAS_PAUSA = [
  /^\/(estudiante|aprendiz)\/inicio\/?$/,
  /^\/estudiante\/cursos\/?$/,
  /^\/(estudiante|aprendiz)\/cursos\/[^/]+\/?$/,
  /^\/estudiante\/cursos\/[^/]+\/parejas\/[^/]+\/?$/,
  /^\/estudiante\/(progreso|actividad|plan)\/?$/,
];
export const ROLES_CON_PAUSA = ['student', 'learner'];
export const rutaConPausa = (ruta) => RUTAS_PAUSA.some((patron) => patron.test(ruta));
