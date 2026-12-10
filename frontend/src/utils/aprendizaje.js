// Fase 5a: textos del perfil, diagnóstico y rutas del aprendiz.
export const NIVELES = [
  { valor: '', texto: 'Prefiero no indicarlo' },
  { valor: 'beginner', texto: 'Principiante' },
  { valor: 'intermediate', texto: 'Intermedio' },
  { valor: 'advanced', texto: 'Avanzado' },
];
export const NIVEL_TEXTO = { beginner: 'Principiante', intermediate: 'Intermedio', advanced: 'Avanzado' };
export const IDIOMAS = [
  { valor: '', texto: 'Sin preferencia' },
  { valor: 'es', texto: 'Español' },
  { valor: 'en', texto: 'Inglés' },
];
export const ESTADO_DIAGNOSTICO = {
  in_progress: { texto: 'En curso', clase: 'processing' },
  paused: { texto: 'En pausa', clase: 'pending' },
  postponed: { texto: 'Pospuesto', clase: 'pending' },
  completed: { texto: 'Terminado', clase: 'active' },
};
export const TIPO_PASO = {
  course: 'Curso del catálogo', lesson: 'Lección', exercise: 'Ejercicio', project: 'Proyecto', assessment: 'Comprobación', custom: 'Paso propio',
};
export const ESTADO_PASO = { pending: 'Pendiente', done: 'Hecho', skipped: 'Saltado' };
export const RESULTADO = { correct: 'Correcta', partial: 'Parcial', incorrect: 'Incorrecta', unknown: 'No lo sabía' };
