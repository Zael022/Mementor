import { Op } from 'sequelize';
import {
  AiMessage, AiThread, Assessment, AssessmentAttempt, Assignment, AssignmentSubmission, Course, CourseStreak, DailyPractice, DailyPracticeAnswer,
  Enrollment, LearningActivityDaily, Lesson, LibraryReadingDaily, LessonActivityDaily, LessonProgress, MemoryGame, QuickQuiz, QuizPlay, QuizPlayAnswer, TopicReview,
  TopicReviewLog, User, UserPreference, sequelize,
} from '../models/index.js';
import { forbidden, invalid, notFound } from '../utils/AppError.js';
import { addDays, appTimeZone, clock, dayKey } from '../utils/clock.js';
import { getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';

// Indicadores de dedicación (Parte B). Informan al docente; nunca calculan ni cambian la nota.
// Solo se mide aprendizaje con significado: tiempo activo con la pestaña visible, prácticas, lecciones,
// entregas y la cantidad (no el contenido) de preguntas al tutor. Nada de mouse, teclas, capturas ni navegación.

const MAX_LATIDO = 60; // segundos por latido
const MAX_DIA = 16 * 3600; // tope diario de tiempo activo por curso
const SIN_ACTIVIDAD_DIAS = 7;
const INTENTOS_SIN_MEJORA = 3;

async function zonaDe(userId) {
  const fila = await UserPreference.findOne({ where: { userId }, attributes: ['timeZone'] });
  return fila?.timeZone || appTimeZone();
}

// Latido de tiempo activo: el servidor nunca cuenta más que el tiempo real desde el latido anterior y descarta repetidos.
export async function heartbeat(user, { courseId, lessonId, seconds, beatId }) {
  if (user.role !== 'student') return { counted: 0 };
  const { course } = await getCourseAccess(user, courseId);
  if (lessonId) {
    const leccion = await Lesson.findOne({ where: { id: lessonId, courseId: course.id, status: 'published' }, attributes: ['id'] });
    if (!leccion) throw notFound('Lección no encontrada.');
  }
  const ahora = clock.now();
  const dia = dayKey(ahora, await zonaDe(user.id));
  return sequelize.transaction(async (transaction) => {
    const clave = { courseId: course.id, studentId: user.id, day: dia };
    let fila = await LearningActivityDaily.findOne({ where: clave, transaction, lock: transaction.LOCK.UPDATE });
    if (!fila) {
      try {
        fila = await LearningActivityDaily.create({ ...clave, institutionId: course.institutionId }, { transaction });
      } catch (error) {
        if (error.name !== 'SequelizeUniqueConstraintError') throw error;
        fila = await LearningActivityDaily.findOne({ where: clave, transaction, lock: transaction.LOCK.UPDATE });
      }
    }
    if (fila.lastBeatId === beatId) return { counted: 0, duplicate: true };
    const transcurrido = fila.lastBeatAt ? Math.floor((ahora - fila.lastBeatAt) / 1000) : MAX_LATIDO;
    const contado = Math.max(0, Math.min(seconds, MAX_LATIDO, transcurrido, MAX_DIA - fila.activeSeconds));
    await fila.update({ activeSeconds: fila.activeSeconds + contado, lastBeatAt: ahora, lastBeatId: beatId }, { transaction });
    if (lessonId && contado > 0) {
      const claveLeccion = { courseId: course.id, lessonId, studentId: user.id, day: dia };
      const [leccion] = await LessonActivityDaily.findOrCreate({ where: claveLeccion, defaults: claveLeccion, transaction });
      await leccion.increment('activeSeconds', { by: contado, transaction });
    }
    return { counted: contado };
  });
}

// Calcula los mismos indicadores para una o varias personas de un curso (así el estudiante y su docente ven lo mismo).
export async function calcular(course, studentIds, { zona = appTimeZone(), hoy = dayKey(clock.now(), zona) } = {}) {
  if (!studentIds.length) return new Map();
  const desde14 = addDays(hoy, -13);
  const desde7 = addDays(hoy, -6);
  const previoDesde = addDays(hoy, -13);
  const previoHasta = addDays(hoy, -7);
  const diaDe = (fecha) => dayKey(new Date(fecha), zona);
  const enSemana = (dia) => dia >= desde7 && dia <= hoy;
  const enPrevia = (dia) => dia >= previoDesde && dia <= previoHasta;
  const inicioVentana = new Date(Date.parse(`${addDays(desde14, -1)}T00:00:00Z`));

  const [tiempos, lecciones, completadas, practicas, quizzes, parejas, intentos, repasos, hilos, entregas, tareas, rachas, matriculas, lectura] = await Promise.all([
    LearningActivityDaily.findAll({ where: { courseId: course.id, studentId: studentIds, day: { [Op.gte]: desde14 } }, raw: true }),
    LessonActivityDaily.findAll({ where: { courseId: course.id, studentId: studentIds, day: { [Op.gte]: desde14 } }, raw: true }),
    LessonProgress.findAll({ where: { studentId: studentIds }, include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'title', 'courseId'], where: { courseId: course.id } }] }),
    DailyPractice.findAll({ where: { courseId: course.id, studentId: studentIds, practiceDay: { [Op.gte]: desde14 } }, include: [{ model: DailyPracticeAnswer, as: 'answers', attributes: ['isCorrect'] }] }),
    QuizPlay.findAll({ where: { studentId: studentIds, status: 'finished' }, include: [{ model: QuickQuiz, as: 'quiz', attributes: ['id', 'title', 'courseId'], where: { courseId: course.id } }, { model: QuizPlayAnswer, as: 'answers', attributes: ['isCorrect', 'answeredAt'] }], order: [['id', 'ASC']] }),
    MemoryGame.findAll({ where: { courseId: course.id, studentId: studentIds, status: 'finished', finishedAt: { [Op.gte]: inicioVentana } }, attributes: ['studentId', 'finishedAt', 'attempts', 'pairCount'], raw: true }),
    AssessmentAttempt.findAll({ where: { studentId: studentIds, status: 'submitted' }, include: [{ model: Assessment, as: 'assessment', attributes: ['id', 'title', 'courseId'], where: { courseId: course.id } }], order: [['id', 'ASC']] }),
    TopicReviewLog.findAll({ where: { reviewedAt: { [Op.gte]: inicioVentana } }, include: [{ model: TopicReview, as: 'review', attributes: ['studentId', 'courseId'], where: { courseId: course.id, studentId: studentIds } }] }),
    AiThread.findAll({ where: { courseId: course.id, userId: studentIds }, attributes: ['id', 'userId'], raw: true }),
    AssignmentSubmission.findAll({ where: { studentId: studentIds }, include: [{ model: Assignment, as: 'assignment', attributes: ['id', 'dueAt', 'courseId'], where: { courseId: course.id } }] }),
    Assignment.findAll({ where: { courseId: course.id, status: 'published', dueAt: { [Op.lt]: clock.now() } }, attributes: ['id'], raw: true }),
    CourseStreak.findAll({ where: { courseId: course.id, studentId: studentIds }, raw: true }),
    Enrollment.findAll({ where: { courseId: course.id, studentId: studentIds }, attributes: ['studentId', 'createdAt'], raw: true }),
    // Parte G: tiempo de lectura activa de las lecturas del curso (aparte: no suma al tiempo activo ni a las alertas).
    LibraryReadingDaily.findAll({ where: { courseId: course.id, studentId: studentIds }, attributes: ['studentId', 'day', 'readingSeconds'], raw: true }),
  ]);
  // Preguntas al tutor: solo se cuentan los mensajes de la persona; el contenido no se lee ni se guarda aquí.
  const hiloDe = new Map(hilos.map((hilo) => [hilo.id, hilo.userId]));
  const preguntas = hilos.length ? await AiMessage.findAll({
    where: { threadId: [...hiloDe.keys()], role: 'user', createdAt: { [Op.gte]: inicioVentana } }, attributes: ['threadId', 'createdAt'], raw: true,
  }) : [];
  const titulosLeccion = new Map();
  const idsLeccion = [...new Set(lecciones.map((fila) => fila.lessonId))];
  if (idsLeccion.length) for (const fila of await Lesson.findAll({ where: { id: idsLeccion }, attributes: ['id', 'title'], raw: true })) titulosLeccion.set(fila.id, fila.title);

  const resultado = new Map();
  for (const id of studentIds) {
    const dias = new Set();
    const marcar = (dia) => { if (dia >= desde14 && dia <= hoy) dias.add(dia); };

    // Tiempo activo por día (últimos 14 días).
    const porDia = Object.fromEntries(Array.from({ length: 14 }, (_, indice) => [addDays(desde14, indice), 0]));
    for (const fila of tiempos.filter((item) => item.studentId === id)) {
      porDia[fila.day] = (porDia[fila.day] || 0) + fila.activeSeconds;
      if (fila.activeSeconds > 0) marcar(fila.day);
    }
    const minutos = (filtro) => Math.round(Object.entries(porDia).filter(([dia]) => filtro(dia)).reduce((suma, [, segundos]) => suma + segundos, 0) / 60);

    // Prácticas: práctica diaria, quizzes rápidos, Parejas, evaluaciones y repaso.
    const practica = { semana: { intentos: 0, respondidas: 0, aciertos: 0, reintentos: 0 }, previa: { intentos: 0, respondidas: 0, aciertos: 0, reintentos: 0 } };
    const sumar = (dia, cambios) => {
      marcar(dia);
      const destino = enSemana(dia) ? practica.semana : enPrevia(dia) ? practica.previa : null;
      if (!destino) return;
      for (const [clave, valor] of Object.entries(cambios)) destino[clave] += valor;
    };
    for (const fila of practicas.filter((item) => item.studentId === id)) {
      if (!fila.answers.length) continue;
      sumar(fila.practiceDay, { intentos: 1, respondidas: fila.answers.length, aciertos: fila.answers.filter((item) => item.isCorrect).length });
    }
    const mejoras = [];
    const agruparIntentos = (filas, clave, titulo, puntaje) => {
      const grupos = new Map();
      for (const fila of filas) {
        const lista = grupos.get(clave(fila)) || { titulo: titulo(fila), puntajes: [] };
        lista.puntajes.push(puntaje(fila));
        grupos.set(clave(fila), lista);
      }
      return grupos;
    };
    const quizzesDe = quizzes.filter((item) => item.studentId === id);
    const vistosQuiz = new Map();
    for (const fila of quizzesDe) {
      const respondidas = fila.answers.filter((item) => item.answeredAt).length;
      const pct = fila.totalQuestions ? Math.round((fila.correctCount / fila.totalQuestions) * 100) : 0;
      const previo = vistosQuiz.get(fila.quizId);
      sumar(diaDe(fila.finishedAt), { intentos: 1, respondidas, aciertos: fila.correctCount, reintentos: previo !== undefined && previo < 100 ? 1 : 0 });
      vistosQuiz.set(fila.quizId, pct);
    }
    for (const fila of parejas.filter((item) => item.studentId === id)) sumar(diaDe(fila.finishedAt), { intentos: 1 });
    const intentosDe = intentos.filter((item) => item.studentId === id);
    const vistosEval = new Map();
    for (const fila of intentosDe) {
      const previo = vistosEval.get(fila.assessmentId);
      sumar(diaDe(fila.submittedAt), { intentos: 1, reintentos: previo !== undefined && previo < 100 ? 1 : 0 });
      vistosEval.set(fila.assessmentId, Number(fila.scorePct));
    }
    for (const fila of repasos.filter((item) => item.review.studentId === id)) sumar(diaDe(fila.reviewedAt), { intentos: 1 });
    for (const [, grupo] of [
      ...agruparIntentos(quizzesDe, (fila) => `quiz-${fila.quizId}`, (fila) => fila.quiz.title, (fila) => (fila.totalQuestions ? Math.round((fila.correctCount / fila.totalQuestions) * 100) : 0)),
      ...agruparIntentos(intentosDe, (fila) => `eval-${fila.assessmentId}`, (fila) => fila.assessment.title, (fila) => Math.round(Number(fila.scorePct))),
    ]) {
      if (grupo.puntajes.length < 2) continue;
      mejoras.push({ title: grupo.titulo, attempts: grupo.puntajes.length, firstPct: grupo.puntajes[0], lastPct: grupo.puntajes.at(-1) });
    }

    // Lecciones: abiertas (con tiempo) y completadas.
    const leccionesDe = lecciones.filter((item) => item.studentId === id);
    const abiertas = (filtro) => new Set(leccionesDe.filter((fila) => filtro(fila.day)).map((fila) => fila.lessonId)).size;
    const tiempoLeccion = new Map();
    for (const fila of leccionesDe) tiempoLeccion.set(fila.lessonId, (tiempoLeccion.get(fila.lessonId) || 0) + fila.activeSeconds);
    const completadasDe = completadas.filter((item) => item.studentId === id);
    for (const fila of completadasDe) marcar(diaDe(fila.completedAt));

    // Tutor y entregas.
    const preguntasDe = preguntas.filter((item) => hiloDe.get(item.threadId) === id).map((item) => diaDe(item.createdAt));
    for (const dia of preguntasDe) marcar(dia);
    const entregasDe = entregas.filter((item) => item.studentId === id);
    for (const fila of entregasDe) marcar(diaDe(fila.submittedAt));
    const aTiempo = entregasDe.filter((fila) => !fila.assignment.dueAt || fila.submittedAt <= fila.assignment.dueAt).length;
    const entregadas = new Set(entregasDe.map((fila) => fila.assignmentId));

    const racha = rachas.find((item) => item.studentId === id);
    const diasSemana = [...dias].filter(enSemana).length;
    const diasPrevia = [...dias].filter(enPrevia).length;
    const ultimo = [...dias].sort().at(-1) || null;
    const matricula = matriculas.find((item) => item.studentId === id);

    // Alertas en lenguaje descriptivo, nunca acusatorio.
    const alertas = [];
    const matriculadoHace = matricula ? (clock.now() - new Date(matricula.createdAt)) / 86400000 : 0;
    if (diasSemana === 0 && matriculadoHace >= SIN_ACTIVIDAD_DIAS) alertas.push({ code: 'inactive_7_days', text: `Sin actividad de aprendizaje en los últimos ${SIN_ACTIVIDAD_DIAS} días.` });
    const sinMejora = mejoras.filter((item) => item.attempts >= INTENTOS_SIN_MEJORA && item.lastPct <= item.firstPct && item.lastPct < 100);
    if (sinMejora.length) alertas.push({ code: 'attempts_without_improvement', text: `Varios intentos sin mejora en «${sinMejora[0].title}»: podría necesitar ayuda.` });

    resultado.set(id, {
      period: { from: desde7, to: hoy, previousFrom: previoDesde, previousTo: previoHasta },
      reading: (() => {
        const mias = lectura.filter((fila) => fila.studentId === id);
        const suma = (filas) => Math.round(filas.reduce((total, fila) => total + fila.readingSeconds, 0) / 60);
        return { weekMinutes: suma(mias.filter((fila) => enSemana(fila.day))), totalMinutes: suma(mias) };
      })(),
      activeTime: { weekMinutes: minutos(enSemana), previousWeekMinutes: minutos(enPrevia), byDay: Object.entries(porDia).map(([day, segundos]) => ({ day, minutes: Math.round(segundos / 60) })) },
      practice: { week: practica.semana, previousWeek: practica.previa, improvement: mejoras },
      lessons: {
        openedWeek: abiertas(enSemana), openedPreviousWeek: abiertas(enPrevia), completedTotal: completadasDe.length,
        completedWeek: completadasDe.filter((fila) => enSemana(diaDe(fila.completedAt))).length,
        timeByLesson: [...tiempoLeccion.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([lessonId, segundos]) => ({ lessonId, title: titulosLeccion.get(lessonId) || 'Lección', minutes: Math.round(segundos / 60) })),
      },
      consistency: { activeDaysWeek: diasSemana, activeDaysPreviousWeek: diasPrevia, currentStreak: racha?.currentDays ?? 0, bestStreak: racha?.bestDays ?? 0, lastActiveDay: ultimo },
      tutor: { questionsWeek: preguntasDe.filter(enSemana).length, questionsPreviousWeek: preguntasDe.filter(enPrevia).length },
      assignments: { submitted: entregasDe.length, onTime: aTiempo, late: entregasDe.length - aTiempo, missing: tareas.filter((tarea) => !entregadas.has(tarea.id)).length },
      alerts: alertas,
      hasData: dias.size > 0 || completadasDe.length > 0 || entregasDe.length > 0,
    });
  }
  return resultado;
}

// «Mi actividad»: el estudiante ve exactamente lo que ve su docente sobre él.
export async function myActivity(user, courseId) {
  if (user.role !== 'student') throw forbidden('Esta vista es para estudiantes.');
  const { course } = await getCourseAccess(user, courseId);
  const zona = await zonaDe(user.id);
  return (await calcular(course, [user.id], { zona })).get(user.id);
}

// Vista individual del docente: queda en la bitácora.
export async function studentActivity(user, courseId, studentId) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  if (!canEdit || user.role !== 'teacher') throw forbidden('Solo el docente del curso ve la actividad individual.');
  const matricula = await Enrollment.findOne({ where: { courseId: course.id, studentId } });
  if (!matricula) throw notFound('Estudiante no encontrado en este curso.');
  const estudiante = await User.findByPk(studentId, { attributes: ['id', 'displayName'] });
  await recordAudit({ actor: user, action: 'activity.viewed', resourceType: 'user', resourceId: studentId, metadata: { courseId: course.id } });
  const datos = (await calcular(course, [studentId], { zona: await zonaDe(studentId) })).get(studentId);
  return { student: { id: estudiante.id, displayName: estudiante.displayName }, ...datos };
}

// Resumen del curso para el docente: una fila por estudiante, sin ranking (orden alfabético).
export async function courseOverview(user, courseId) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  if (!canEdit || user.role !== 'teacher') throw forbidden('Solo el docente del curso ve la actividad de sus estudiantes.');
  const matriculas = await Enrollment.findAll({ where: { courseId: course.id, status: 'active' }, include: [{ model: User, as: 'student', attributes: ['id', 'displayName'] }] });
  const ids = matriculas.map((fila) => fila.studentId);
  const datos = await calcular(course, ids);
  await recordAudit({ actor: user, action: 'activity.course_viewed', resourceType: 'course', resourceId: course.id, metadata: { students: ids.length } });
  return matriculas
    .map((fila) => ({ student: { id: fila.studentId, displayName: fila.student?.displayName }, ...pick(datos.get(fila.studentId)) }))
    .sort((a, b) => a.student.displayName.localeCompare(b.student.displayName, 'es'));
}

const pick = (item) => ({
  weekMinutes: item.activeTime.weekMinutes, previousWeekMinutes: item.activeTime.previousWeekMinutes,
  activeDaysWeek: item.consistency.activeDaysWeek, practiceWeek: item.practice.week.intentos, lessonsCompletedWeek: item.lessons.completedWeek,
  tutorQuestionsWeek: item.tutor.questionsWeek, onTime: item.assignments.onTime, late: item.assignments.late, missing: item.assignments.missing,
  lastActiveDay: item.consistency.lastActiveDay, alerts: item.alerts,
  readingWeekMinutes: item.reading.weekMinutes, readingTotalMinutes: item.reading.totalMinutes,
});

// CSV del curso (solo el docente). Comillas dobles y protección contra fórmulas.
export async function courseCsv(user, courseId) {
  const filas = await courseOverview(user, courseId);
  const celda = (valor) => {
    let texto = valor === null || valor === undefined ? '' : String(valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return `"${texto.replace(/"/g, '""')}"`;
  };
  const encabezado = ['Estudiante', 'Minutos activos (7 días)', 'Minutos semana anterior', 'Días activos (7 días)', 'Prácticas (7 días)', 'Lecciones completadas (7 días)', 'Preguntas al tutor (7 días)', 'Entregas a tiempo', 'Entregas tarde', 'Tareas vencidas sin entregar', 'Último día activo', 'Alertas', 'Minutos de lectura (7 días)', 'Minutos de lectura (total)'];
  const lineas = filas.map((fila) => [fila.student.displayName, fila.weekMinutes, fila.previousWeekMinutes, fila.activeDaysWeek, fila.practiceWeek, fila.lessonsCompletedWeek, fila.tutorQuestionsWeek, fila.onTime, fila.late, fila.missing, fila.lastActiveDay || '', fila.alerts.map((alerta) => alerta.text).join(' '), fila.readingWeekMinutes, fila.readingTotalMinutes]);
  return `${String.fromCharCode(0xfeff)}${[encabezado, ...lineas].map((fila) => fila.map(celda).join(',')).join('\r\n')}\r\n`;
}

// Administración y auditoría: solo agregados por curso, sin datos individuales.
export async function institutionAggregates(user) {
  if (!['institution_admin', 'auditor'].includes(user.role)) throw forbidden();
  const cursos = await Course.findAll({ where: { institutionId: user.institutionId, status: 'published' }, attributes: ['id', 'code', 'title', 'institutionId'], order: [['title', 'ASC']] });
  const salida = [];
  for (const course of cursos) {
    const ids = (await Enrollment.findAll({ where: { courseId: course.id, status: 'active' }, attributes: ['studentId'], raw: true })).map((fila) => fila.studentId);
    const datos = [...(await calcular(course, ids)).values()];
    const promedio = (lista) => (lista.length ? Math.round(lista.reduce((suma, valor) => suma + valor, 0) / lista.length) : 0);
    const entregas = datos.reduce((suma, item) => suma + item.assignments.submitted, 0);
    salida.push({
      course: { id: course.id, code: course.code, title: course.title },
      students: ids.length,
      activeThisWeek: datos.filter((item) => item.consistency.activeDaysWeek > 0).length,
      averageWeekMinutes: promedio(datos.map((item) => item.activeTime.weekMinutes)),
      practiceWeek: datos.reduce((suma, item) => suma + item.practice.week.intentos, 0),
      onTimeRate: entregas ? Math.round((datos.reduce((suma, item) => suma + item.assignments.onTime, 0) / entregas) * 100) : null,
    });
  }
  return salida;
}

// Retención: la actividad diaria se guarda mientras dure el curso (se borra al archivarlo).
export async function purgeArchivedActivity() {
  const archivados = (await Course.findAll({ where: { status: 'archived' }, attributes: ['id'], raw: true })).map((fila) => fila.id);
  if (!archivados.length) return 0;
  const lecciones = await LessonActivityDaily.destroy({ where: { courseId: archivados } });
  const diarios = await LearningActivityDaily.destroy({ where: { courseId: archivados } });
  return lecciones + diarios;
}

export function validarLatido({ seconds }) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_LATIDO) throw invalid('Latido no válido.');
}
