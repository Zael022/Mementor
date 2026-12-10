import { Op } from 'sequelize';
import { ClassSession, PersonalNote, SessionAttendance } from '../models/index.js';
import { invalid, notFound } from '../utils/AppError.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { listCourses } from './courseService.js';
import { INCLUIR_AULA } from './campusService.js';
import { sessionDto, sessionState } from './sessionService.js';
import { videoPropioDisponible } from './videoService.js';

// Fase 6: historial de reuniones (20) y apuntes privados por clase (15).
// Los cursos salen de listCourses (rol, institución y matrícula): no se abren permisos nuevos.
const MAX_CURSOS = 100;
const MAX_CLASES = 300;
const MAX_APUNTES_CLASE = 500;
const ROLES = ['institution_admin', 'teacher', 'student', 'learner'];

const normal = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export async function misReuniones(user, { when = 'all', courseId = null, q = '', withNotes = false } = {}) {
  if (!ROLES.includes(user.role)) return { sessions: [], courses: [] };
  const { data: cursos } = await listCourses(user, { page: 1, limit: MAX_CURSOS, offset: 0 });
  const titulos = new Map(cursos.map((curso) => [curso.id, curso.title]));
  const ids = courseId ? cursos.filter((curso) => curso.id === courseId).map((curso) => curso.id) : [...titulos.keys()];
  if (!ids.length) return { sessions: [], courses: cursos.map((curso) => ({ id: curso.id, title: curso.title })) };

  const staff = !esAlumno(user);
  const filas = await ClassSession.findAll({
    where: { courseId: { [Op.in]: ids } },
    include: [{ model: SessionAttendance, as: 'attendance', attributes: ['studentId'] }, INCLUIR_AULA],
    order: [['startsAt', 'DESC']], limit: MAX_CLASES,
  });
  const apuntes = await PersonalNote.findAll({ where: { userId: user.id, sessionId: { [Op.in]: filas.map((fila) => fila.id) } }, attributes: ['sessionId', 'updatedAt'] });
  const conApunte = new Map(apuntes.map((apunte) => [String(apunte.sessionId), apunte.updatedAt]));
  const ahora = new Date();
  const texto = normal(q).trim().slice(0, 100);

  const sessions = filas
    .map((fila) => ({
      ...sessionDto(fila, { canEdit: staff, attendanceCount: fila.attendance.length, attended: fila.attendance.some((row) => row.studentId === user.id) }),
      courseTitle: titulos.get(fila.courseId),
      hasNote: conApunte.has(String(fila.id)),
      noteUpdatedAt: conApunte.get(String(fila.id)) ?? null,
    }))
    // El enlace de la reunión nunca viaja en el historial (se obtiene al «Entrar»).
    .map(({ meetingUrl, ...resto }) => resto) // eslint-disable-line no-unused-vars
    .filter((sesion) => {
      const estado = sessionState(sesion, ahora);
      if (when === 'past' && !['ended', 'cancelled'].includes(estado)) return false;
      if (when === 'upcoming' && !['upcoming', 'live'].includes(estado)) return false;
      if (withNotes && !sesion.hasNote) return false;
      return !texto || normal(`${sesion.title} ${sesion.courseTitle} ${sesion.description || ''}`).includes(texto);
    });
  // Próximas: de la más cercana a la más lejana; pasadas: de la más reciente hacia atrás.
  if (when === 'upcoming') sessions.reverse();
  return {
    sessions,
    courses: cursos.map((curso) => ({ id: curso.id, title: curso.title })),
    videoAvailable: staff ? await videoPropioDisponible(user) : undefined,
  };
}

// ---------- 15: apunte de una clase (solo de quien lo escribe) ----------
const apunteDto = (nota) => (nota ? { id: nota.id, sessionId: nota.sessionId, title: nota.title, body: nota.body, updatedAt: nota.updatedAt } : null);

async function claseVisible(user, sessionId) {
  const session = sessionId ? await ClassSession.findByPk(sessionId) : null;
  if (!session) throw notFound('Clase no encontrada.');
  // Cualquiera que pueda ver el curso (docente, administración o matrícula) puede tomar apuntes de sus clases.
  await getCourseAccess(user, session.courseId);
  return session;
}

export async function verApunteClase(user, sessionId) {
  const session = await claseVisible(user, sessionId);
  return apunteDto(await PersonalNote.findOne({ where: { userId: user.id, sessionId: session.id } }));
}

export async function guardarApunteClase(user, sessionId, { body }) {
  const session = await claseVisible(user, sessionId);
  const existente = await PersonalNote.findOne({ where: { userId: user.id, sessionId: session.id } });
  if (existente) {
    await existente.update({ body });
    return apunteDto(existente);
  }
  if (await PersonalNote.count({ where: { userId: user.id, sessionId: { [Op.ne]: null } } }) >= MAX_APUNTES_CLASE) {
    throw invalid(`Puedes guardar hasta ${MAX_APUNTES_CLASE} apuntes de clase; borra alguno antiguo.`);
  }
  const nota = await PersonalNote.create({
    userId: user.id, sessionId: session.id, courseId: session.courseId, body, pinned: false,
    title: `Clase: ${session.title}`.slice(0, 160),
  });
  return apunteDto(nota);
}

export async function borrarApunteClase(user, sessionId) {
  const session = await claseVisible(user, sessionId);
  const borradas = await PersonalNote.destroy({ where: { userId: user.id, sessionId: session.id } });
  if (!borradas) throw notFound('Esta clase no tiene apuntes tuyos.');
}
