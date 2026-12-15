import { z } from 'zod';
import { isCalendarDate } from '../utils/dates.js';

// Define las reglas de los datos que recibe la API.
const text = (max, min = 1) => z.string().trim().min(min, 'Este campo es obligatorio.').max(max, `Máximo ${max} caracteres.`);
const id = z.number().int().positive();
const email = z.string().trim().toLowerCase().email('Correo no válido.').max(190);

export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
export const demoLoginSchema = z.object({ role: z.enum(['student', 'teacher', 'institution_admin', 'auditor', 'platform_admin', 'learner']) });
// Cuentas de revisión: perfil al que se cambia.
export const reviewSwitchSchema = demoLoginSchema;
// La activación exige aceptar de forma explícita los términos y la política de privacidad.
const mustAccept = (message) => z.literal(true, { error: message });
export const activateSchema = z.object({
  token: z.string().trim().length(64),
  password: z.string().min(1).max(200),
  acceptTerms: mustAccept('Debes aceptar los términos y condiciones.'),
  acceptPrivacy: mustAccept('Debes aceptar la política de privacidad.'),
});

export const institutionSchema = z.object({ name: text(150, 2), slug: text(100).optional() });
export const inviteUserSchema = z.object({
  email,
  displayName: text(120, 2),
  role: z.enum(['institution_admin', 'teacher', 'student', 'auditor']),
});
export const inviteAdminSchema = z.object({ email, displayName: text(120, 2) });
export const updateUserSchema = z.object({
  displayName: text(120, 2).optional(),
  status: z.enum(['active', 'disabled']).optional(),
}).refine((data) => Object.keys(data).length > 0, 'No hay cambios.');

export const courseSchema = z.object({
  code: text(40).regex(/^[A-Za-z0-9._-]+$/, 'Usa solo letras, números, punto, guion o guion bajo.'),
  title: text(180, 2),
  description: z.string().trim().max(5000).optional(),
});
export const updateCourseSchema = z.object({
  title: text(180, 2).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
}).refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const userRefSchema = z.object({ userId: id });
export const enrollSchema = z.object({ studentId: id });

export const moduleSchema = z.object({ title: text(180, 2) });
export const topicSchema = z.object({ title: text(180, 2), learningObjective: z.string().trim().max(500).optional() });
export const prerequisitesSchema = z.object({ prerequisiteTopicIds: z.array(id).max(20) });
const videoUrl = z.string().trim().max(500).nullable().optional();
export const lessonSchema = z.object({ title: text(180, 2), bodyMd: text(60000), videoUrl });
export const updateLessonSchema = z.object({
  title: text(180, 2).optional(),
  bodyMd: text(60000).optional(),
  videoUrl,
  status: z.enum(['draft', 'published']).optional(),
}).refine((data) => Object.keys(data).length > 0, 'No hay cambios.');

export const assessmentSchema = z.object({
  title: text(180, 2),
  topicId: id,
  passingScore: z.number().int().min(1).max(100).default(60),
  maxAttempts: z.number().int().min(1).max(20).default(3),
});
export const questionSchema = z.object({
  stem: text(4000, 3),
  explanation: z.string().trim().max(4000).optional(),
  points: z.number().int().min(1).max(100).default(1),
  topicId: id.optional(),
  options: z.array(z.object({ body: text(500), isCorrect: z.boolean() })).min(2, 'Agrega al menos dos opciones.').max(6),
}).refine((data) => data.options.filter((option) => option.isCorrect).length === 1, 'Debe haber exactamente una opción correcta.');
export const submitSchema = z.object({
  answers: z.array(z.object({ questionId: id, selectedOptionId: id })).max(200),
});

export const threadSchema = z.object({ title: z.string().trim().max(180).optional() });
export const tutorMessageSchema = z.object({ question: text(2000, 3), intent: z.enum(['hint', 'rephrase']).optional() });

// --- Aula: clases en vivo, anuncios, materiales, comentarios y tareas ---
const httpsUrl = z.string().trim().max(500).url('Enlace no válido.').refine((value) => value.startsWith('https://'), 'El enlace debe comenzar con https://');
const optionalId = id.nullable().optional();
// «notify» solo dice si se avisa: por sí solo no es un cambio.
const hayCambios = (data) => Object.keys(data).some((clave) => clave !== 'notify');

const sessionFields = {
  title: text(180, 2),
  description: z.string().trim().max(2000).optional(),
  startsAt: z.coerce.date(),
  durationMinutes: z.number().int().min(10).max(480).default(60),
  // Parte E: el enlace no aplica a una clase presencial; el servicio valida la combinación con el aula.
  meetingUrl: httpsUrl.nullable().optional(),
  modality: z.enum(['virtual', 'in_person', 'hybrid']).default('virtual'),
  classroomId: optionalId,
  topicId: optionalId,
  // Fase 6 (14): sala propia con LiveKit en lugar del enlace externo (sin valor por defecto: el servicio decide).
  videoProvider: z.enum(['external', 'livekit']).optional(),
};
export const sessionSchema = z.object(sessionFields);
export const updateSessionSchema = z.object({
  ...sessionFields,
  durationMinutes: z.number().int().min(10).max(480),
  modality: z.enum(['virtual', 'in_person', 'hybrid']),
  status: z.enum(['scheduled', 'cancelled']),
  recordingUrl: httpsUrl.nullable(),
  // Parte F: «Avisar a los estudiantes de este cambio» (por defecto sí).
  notify: z.boolean(),
}).partial().refine(hayCambios, 'No hay cambios.');

export const announcementSchema = z.object({ title: text(180, 2), body: text(5000) });
export const materialLinkSchema = z.object({ title: text(180, 2), url: httpsUrl, lessonId: optionalId });
export const commentSchema = z.object({ body: text(4000), parentId: optionalId });
// Fase 3: permisos por material, política de comentarios y comentarios del material.
export const materialPermissionSchema = z.object({ role: z.enum(['editor', 'commenter', 'viewer']) }).strict();
export const updateMaterialSchema = z.object({
  title: text(180, 2).optional(),
  commentPolicy: z.enum(['course', 'restricted', 'closed']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const materialCommentSchema = z.object({ body: text(2000), parentId: optionalId }).strict();

const assignmentFields = {
  title: text(180, 2),
  instructions: text(20000),
  dueAt: z.coerce.date().nullable().optional(),
  maxPoints: z.number().int().min(1).max(1000).default(100),
  topicId: optionalId,
};
export const assignmentSchema = z.object(assignmentFields);
export const updateAssignmentSchema = z.object({
  ...assignmentFields,
  maxPoints: z.number().int().min(1).max(1000),
  status: z.enum(['draft', 'published']),
  notify: z.boolean(),
}).partial().refine(hayCambios, 'No hay cambios.');
export const submissionSchema = z.object({ body: text(20000), linkUrl: httpsUrl.nullable().optional() });
export const gradeSchema = z.object({ gradePoints: z.number().int().min(0).max(1000), feedback: z.string().trim().max(5000).optional(), notify: z.boolean().optional() });

// --- Fuentes del tutor, Drive y topes ---
const limit = z.number().int().min(0).max(1000000).nullable().optional();
export const institutionLimitsSchema = z.object({ maxDocuments: limit, aiDailyQuestionLimit: limit })
  .refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
// Los identificadores de Drive solo tienen letras, números, guion y guion bajo.
const driveId = z.string().trim().min(10).max(128).regex(/^[A-Za-z0-9_-]+$/, 'El identificador de carpeta no es válido.');
export const driveFolderSchema = z.object({ folderId: driveId, label: text(180, 2) });
export const driveLinkSchema = z.object({ driveFolderId: id });

// Quizzes rápidos, práctica diaria y política de nota.
export const quickQuizSchema = z.object({
  title: text(180, 2),
  secondsPerQuestion: z.number().int().min(5, 'Mínimo 5 segundos.').max(120, 'Máximo 120 segundos.').default(20),
});
export const updateQuickQuizSchema = z.object({
  title: text(180, 2).optional(),
  secondsPerQuestion: z.number().int().min(5).max(120).optional(),
}).refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const quickQuestionSchema = z.object({
  prompt: text(500, 3),
  options: z.array(z.object({ body: text(200), isCorrect: z.boolean() })).min(2, 'Agrega al menos dos opciones.').max(4, 'Máximo cuatro opciones.'),
});
export const quickAnswerSchema = z.object({ questionId: id, optionId: id.nullable() });
export const dailyAnswerSchema = z.object({ questionId: id, optionId: id });
// Parejas: tamaño del tablero y cartas con identificador opaco.
const memoryCardId = z.string().regex(/^[A-Za-z0-9_-]{8,24}$/, 'Carta no válida.');
export const memoryGameSchema = z.object({ pairs: z.union([z.literal(6), z.literal(8)]).optional() }).strict();
export const memoryRevealSchema = z.object({ cardId: memoryCardId }).strict();
export const memoryMatchSchema = z.object({ cardIds: z.array(memoryCardId).length(2) }).strict()
  .refine((data) => data.cardIds[0] !== data.cardIds[1], 'Elige dos cartas distintas.');
const bonusValue = z.number().min(0).max(10).multipleOf(0.01, 'Usa como máximo dos decimales.');
export const gradePolicySchema = z.object({
  assessmentsWeight: z.number().int().min(0).max(100),
  assignmentsWeight: z.number().int().min(0).max(100),
  classworkWeight: z.number().int().min(0).max(100),
  quizBonus: bonusValue,
  streakDayBonus: bonusValue,
  bonusCap: bonusValue,
});
export const classWorkItemSchema = z.object({
  title: text(180, 2),
  maxPoints: z.number().int().min(1).max(1000).default(100),
  workDate: z.string().refine(isCalendarDate, 'Fecha no válida (esa fecha no existe en el calendario).').nullable().optional(),
});
export const classWorkGradesSchema = z.object({
  grades: z.array(z.object({
    studentId: id,
    // null borra la calificación de ese estudiante.
    points: z.number().min(0).max(1000).multipleOf(0.01).nullable(),
    feedback: z.string().trim().max(1000).optional(),
  })).min(1).max(500),
  notify: z.boolean().optional(),
});
// Datos personales propios: un texto vacío borra el dato opcional.
const optionalText = (max) => z.string().trim().max(max, `Máximo ${max} caracteres.`).optional();
export const profileSchema = z.object({
  displayName: text(120, 2).optional(),
  firstName: optionalText(80),
  lastName: optionalText(80),
  phone: z.string().trim().max(30).regex(/^$|^\+?[0-9 ()-]{6,30}$/, 'Usa solo números, espacios, guiones, paréntesis y un + inicial.').optional(),
  bio: optionalText(500),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) });
export const emailChangeSchema = z.object({ currentPassword: z.string().min(1).max(200), newEmail: email });

// --- Personalización ---
// Fecha AAAA-MM-DD que además existe en el calendario.
const day = z.string().refine(isCalendarDate, 'Usa una fecha real en formato AAAA-MM-DD.');
const timeZone = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_+\-/]+$/, 'Zona horaria no válida.');
export const preferencesSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).optional(),
  textScale: z.union([z.literal(100), z.literal(115), z.literal(130), z.literal(150)]).optional(),
  highContrast: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  readingSpacing: z.boolean().optional(),
  underlineLinks: z.boolean().optional(),
  timeZone: timeZone.nullable().optional(),
  dailyGoalMinutes: z.number().int().min(10).max(240).nullable().optional(),
  practiceSize: z.union([z.literal(5), z.literal(10), z.literal(15)]).optional(),
  emailReminders: z.boolean().optional(),
  showMascots: z.boolean().optional(),
  showBigCelebrations: z.boolean().optional(),
  pausaWalks: z.boolean().optional(),
  pausaHidden: z.boolean().optional(),
  pausaHiddenToday: z.boolean().optional(),
  notifyPublications: z.enum(['immediate', 'daily', 'never']).optional(),
  notifyDates: z.enum(['immediate', 'daily', 'never']).optional(),
  notifyGrades: z.enum(['immediate', 'daily', 'never']).optional(),
  notifyClasses: z.enum(['immediate', 'daily', 'never']).optional(),
  activityNoticeSeen: z.literal(true).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');

export const selfReviewSchema = z.object({ grade: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) });

export const studyPlanSchema = z.object({
  targetDate: day,
  minutesPerSession: z.number().int().min(15).max(240),
  studyDays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  timeZone: timeZone.optional(),
});
export const studyPlanItemSchema = z.object({
  status: z.enum(['pending', 'done', 'skipped']).optional(),
  scheduledDate: day.optional(),
  minutes: z.number().int().min(5).max(240).optional(),
}).refine((data) => Object.keys(data).length > 0, 'No hay cambios.');

// Recuperación de contraseña.
export const forgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().email('Correo no válido.').max(190) });
// Resultado de los recordatorios que n8n intentó enviar en una página.
export const reminderDeliveriesSchema = z.object({
  day,
  results: z.array(z.object({ userId: z.number().int().positive(), status: z.enum(['sent', 'failed']) })).min(1).max(500),
}).strict();
export const confirmEmailSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Enlace no válido.') });
export const resetPasswordSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Enlace no válido.'), password: z.string().min(10).max(200) });

// Gobernanza de datos.
export const consentSchema = z.object({ documents: z.array(z.enum(['terms', 'privacy'])).min(1).max(2) });
export const deletionRequestSchema = z.object({
  password: z.string().min(1, 'Escribe tu contraseña para confirmar tu identidad.').max(200),
  reason: z.string().trim().max(500).optional(),
  confirm: z.literal(true, { error: 'Confirma que entiendes que la baja no se puede deshacer.' }),
});

// Datos que envía n8n.
export const exchangeRateInSchema = z.object({
  date: z.string().refine(isCalendarDate, 'Fecha no válida (AAAA-MM-DD y que exista en el calendario).'),
  buy: z.number().positive().max(10000),
  sell: z.number().positive().max(10000),
});
export const notifiedSchema = z.object({ status: z.enum(['sent', 'failed']) });

// Búsqueda del curso (Parte D). Los parámetros llegan como texto en la URL.
const idTexto = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const diaTexto = z.string().refine(isCalendarDate, 'Fecha no válida (AAAA-MM-DD).');
const TIPOS_BUSQUEDA = ['announcement', 'material', 'lesson', 'assignment', 'session', 'recording', 'assessment', 'quiz', 'document'];
// Búsqueda global de la cabecera: solo el texto, acotado.
export const globalSearchSchema = z.object({
  q: z.string().trim().min(1, 'Escribe qué buscar.').max(100, 'La búsqueda admite hasta 100 caracteres.'),
}).strict();

export const courseSearchSchema = z.object({
  q: z.string().trim().max(100, 'La búsqueda admite hasta 100 caracteres.').default(''),
  types: z.string().max(200).optional()
    .transform((valor) => (valor ? [...new Set(valor.split(',').map((tipo) => tipo.trim()).filter(Boolean))] : []))
    .refine((lista) => lista.every((tipo) => TIPOS_BUSQUEDA.includes(tipo)), 'Tipo de contenido no válido.'),
  moduleId: idTexto.optional(),
  topicId: idTexto.optional(),
  sessionId: idTexto.optional(),
  authorId: idTexto.optional(),
  from: diaTexto.optional(),
  to: diaTexto.optional(),
  withFile: z.enum(['1', 'true', '0', 'false']).optional().transform((valor) => valor === '1' || valor === 'true'),
  order: z.enum(['newest', 'oldest', 'relevance']).default('newest'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).refine((datos) => !datos.from || !datos.to || datos.from <= datos.to, { message: 'La fecha inicial debe ser anterior a la final.', path: ['from'] });

// Baja de una categoría de avisos con el enlace del correo (Parte F).
export const unsubscribeSchema = z.object({ token: z.string().trim().min(30).max(100) });

// Asistencia y justificaciones (Parte I).
const diaAsistencia = z.string().refine(isCalendarDate, 'Usa una fecha real en formato AAAA-MM-DD.');
export const rollQuerySchema = z.object({
  sessionId: z.coerce.number().int().positive().optional(),
  date: diaAsistencia.optional(),
}).refine((datos) => Boolean(datos.sessionId) !== Boolean(datos.date), 'Elige una clase o una fecha (solo una).');
export const rollSchema = z.object({
  sessionId: id.optional(),
  date: diaAsistencia.optional(),
  entries: z.array(z.object({
    studentId: id,
    status: z.enum(['present', 'late', 'absent']),
    lateMinutes: z.number().int().min(1).max(600).nullable().optional(),
    note: z.string().trim().max(300).optional(),
  })).min(1).max(500),
}).refine((datos) => Boolean(datos.sessionId) !== Boolean(datos.date), 'Elige una clase o una fecha (solo una).');
export const attendanceQuerySchema = z.object({
  from: diaAsistencia.optional(),
  to: diaAsistencia.optional(),
  studentId: z.coerce.number().int().positive().optional(),
  status: z.enum(['pending', 'accepted', 'rejected']).optional(),
});
export const justificationReviewSchema = z.object({
  decision: z.enum(['accept', 'reject']),
  reason: z.string().trim().max(500).optional(),
});
export const justificationDaysSchema = z.object({ justificationDays: z.number().int().min(1).max(30) });

// Latido de tiempo activo (Parte B): como mucho 60 s por latido y un identificador único para descartar repetidos.
export const heartbeatSchema = z.object({
  courseId: id,
  lessonId: id.optional(),
  seconds: z.number().int().min(1).max(60),
  beatId: z.string().regex(/^[A-Za-z0-9-]{8,40}$/, 'Identificador de latido no válido.'),
}).strict();

// Retroalimentación de clases y foros (Parte C).
const CATEGORIAS_RETRO = ['not_understood', 'pace_fast', 'pace_slow', 'av_problems', 'more_examples', 'liked', 'other'];
const CATEGORIAS_ALERTA = ['threat_violence', 'harassment', 'discrimination', 'sexual', 'self_harm', 'personal_data', 'academic_fraud', 'other'];
const camposRetro = {
  rating: z.number().int().min(1).max(5).nullable().optional(),
  categories: z.array(z.enum(CATEGORIAS_RETRO)).max(CATEGORIAS_RETRO.length).default([]),
  videoSecond: z.number().int().min(0).max(86400).nullable().optional(),
  partText: z.string().trim().max(200, 'Máximo 200 caracteres.').optional(),
  comment: z.string().trim().max(1000, 'Máximo 1000 caracteres.').optional(),
};
export const feedbackSchema = z.object({ sessionId: id.optional(), lessonId: id.optional(), ...camposRetro }).strict()
  .refine((datos) => Boolean(datos.sessionId) !== Boolean(datos.lessonId), 'Elige una clase o una lección (solo una).');
export const feedbackUpdateSchema = z.object(camposRetro).strict();
export const feedbackTargetQuerySchema = z.object({ sessionId: idTexto.optional(), lessonId: idTexto.optional() })
  .refine((datos) => Boolean(datos.sessionId) !== Boolean(datos.lessonId), 'Elige una clase o una lección (solo una).');
export const reportSchema = z.object({
  category: z.enum(CATEGORIAS_ALERTA, { error: 'Elige un motivo.' }),
  reason: z.string().trim().max(500, 'Máximo 500 caracteres.').optional(),
}).strict();
export const forumTopicSchema = z.object({ title: text(160, 3), body: text(4000, 2) }).strict();
export const forumPostSchema = z.object({ body: text(4000, 2) }).strict();
export const forumTopicsQuerySchema = z.object({ q: z.string().trim().max(100).optional(), page: z.coerce.number().int().min(1).max(1000).optional() });
export const forumModeratorSchema = z.object({ email }).strict();
// Filtros de la bitácora (componente 33); la paginación se lee aparte.
export const auditQuerySchema = z.object({
  page: z.string().regex(/^\d{1,6}$/).optional(),
  limit: z.string().regex(/^\d{1,3}$/).optional(),
  action: z.string().trim().regex(/^[a-z_]+(\.[a-z_]*)?$/, 'Acción no válida.').max(80).optional(),
  resourceType: z.string().trim().regex(/^[a-z_]+$/, 'Tipo no válido.').max(60).optional(),
  actorId: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  outcome: z.enum(['success', 'failure']).optional(),
}).strict();
export const alertsQuerySchema = z.object({ status: z.enum(['open', 'in_review', 'closed']).optional() });
export const alertOpenSchema = z.object({ reason: text(500, 10), revealIdentity: z.boolean().optional() }).strict();
export const alertActionSchema = z.object({
  action: z.enum(['hide', 'restore', 'warn', 'suspend', 'close']),
  note: z.string().trim().max(500).optional(),
  days: z.number().int().min(1).max(30).optional(),
}).strict();
export const safetyProtocolSchema = z.object({ protocol: z.string().trim().max(4000) }).strict();

// Sedes, edificios y aulas (Parte E).
const latitud = z.number({ error: 'La latitud debe ser un número.' }).min(-90, 'La latitud va de -90 a 90.').max(90, 'La latitud va de -90 a 90.');
const longitud = z.number({ error: 'La longitud debe ser un número.' }).min(-180, 'La longitud va de -180 a 180.').max(180, 'La longitud va de -180 a 180.');
const textoLargo = (max) => z.string().trim().max(max, `Máximo ${max} caracteres.`).nullable().optional().transform((valor) => valor || null);
const camposSede = {
  name: text(120, 2), address: text(300, 5), latitude: latitud, longitude: longitud,
  openingHours: textoLargo(300), phone: z.string().trim().max(40).regex(/^[0-9+()\-\s]*$/, 'Usa solo números y + ( ) -.').nullable().optional().transform((valor) => valor || null),
  accessNotes: textoLargo(2000), directions: textoLargo(4000),
};
export const campusSchema = z.object(camposSede).strict();
export const campusUpdateSchema = z.object(camposSede).partial().strict().refine((datos) => Object.keys(datos).length > 0, 'No hay cambios.');
const camposEdificio = {
  name: text(120, 1), latitude: latitud.nullable().optional(), longitude: longitud.nullable().optional(), directions: textoLargo(4000),
  hasRamp: z.boolean().optional(), hasElevator: z.boolean().optional(), hasAccessibleRestroom: z.boolean().optional(),
};
const ambasCoordenadas = (datos) => (datos.latitude == null) === (datos.longitude == null);
export const buildingSchema = z.object(camposEdificio).strict().refine(ambasCoordenadas, 'Indica latitud y longitud juntas.');
export const buildingUpdateSchema = z.object(camposEdificio).partial().strict()
  .refine((datos) => Object.keys(datos).length > 0, 'No hay cambios.')
  .refine((datos) => !('latitude' in datos || 'longitude' in datos) || ambasCoordenadas(datos), 'Indica latitud y longitud juntas.');
const camposAula = {
  name: text(120, 1), buildingId: optionalId, floor: textoLargo(30), capacity: z.number().int().min(1).max(5000).nullable().optional(), directions: textoLargo(4000),
};
export const classroomSchema = z.object(camposAula).strict();
export const classroomUpdateSchema = z.object(camposAula).partial().strict().refine((datos) => Object.keys(datos).length > 0, 'No hay cambios.');

// Control de salida de pestaña (Parte H).
const pasoEscala = z.object({ type: z.enum(['warning', 'penalty', 'finish']), pct: z.number().min(1).max(100).optional() }).strict()
  .refine((paso) => paso.type !== 'penalty' || paso.pct != null, 'Indica el porcentaje de la penalización.');
export const exitConfigSchema = z.object({
  mode: z.enum(['off', 'log', 'penalize', 'penalize_finish']).optional(),
  toleranceSeconds: z.number().int().min(1).max(60).optional(),
  scale: z.array(pasoEscala).min(1).max(10)
    .refine((pasos) => pasos.findIndex((paso) => paso.type === 'finish') === -1 || pasos.findIndex((paso) => paso.type === 'finish') === pasos.length - 1, 'La finalización debe ser el último paso.')
    .optional(),
  fullscreen: z.boolean().optional(),
  penaltyCapPct: z.number().int().min(0).max(100).optional(),
}).strict().refine((datos) => Object.keys(datos).length > 0, 'No hay cambios.');
export const exitExemptionSchema = z.object({
  kind: z.enum(['exempt', 'extra_tolerance']),
  toleranceSeconds: z.number().int().min(1).max(300).nullable().optional(),
  note: z.string().trim().max(300).optional(),
}).strict();
const respuestasParciales = z.array(z.object({ questionId: id, selectedOptionId: id }).strict()).max(500).optional();
export const exitEventSchema = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9-]{8,40}$/, 'Identificador de evento no válido.'),
  kind: z.enum(['hidden', 'blur', 'fullscreen', 'offline']),
  durationMs: z.number().int().min(0).max(86400000),
  answers: respuestasParciales,
}).strict();
export const attemptBeatSchema = z.object({ fresh: z.boolean().optional(), offlineMs: z.number().int().min(0).max(86400000).optional(), answers: respuestasParciales }).strict();
export const attemptDraftSchema = z.object({ answers: respuestasParciales.unwrap() }).strict();
export const exitJustificationSchema = z.object({ text: text(1000, 3) }).strict();
export const exitReasonSchema = z.object({ reason: text(500, 5) }).strict();
export const reopenAttemptSchema = z.object({ reason: text(500, 5), minutes: z.number().int().min(5).max(240) }).strict();

// Biblioteca virtual (Parte G). Los datos del libro llegan como campos de formulario (multipart).
const LICENCIAS_LIBRO = ['public_domain', 'cc0', 'cc_by', 'cc_by_sa', 'cc_by_nc', 'cc_by_nc_sa', 'cc_by_nd', 'cc_by_nc_nd', 'open_textbook', 'institutional_own', 'institutional_license'];
const opcionalTexto = (max) => z.string().trim().max(max, `Máximo ${max} caracteres.`).optional().transform((valor) => valor || null);
const booleanoFormulario = z.union([z.boolean(), z.enum(['true', 'false'])]).transform((valor) => valor === true || valor === 'true');
const camposLibro = {
  title: text(200, 2), authors: text(300, 2), subject: opcionalTexto(80), level: opcionalTexto(80),
  language: z.string().trim().min(2).max(40).default('Español'),
  year: z.union([z.coerce.number().int().min(1000).max(2100), z.literal('')]).optional().transform((valor) => (valor === '' || valor == null ? null : valor)),
  description: opcionalTexto(4000),
  license: z.enum(LICENCIAS_LIBRO, { error: 'Declara una licencia válida: sin licencia el libro no se publica.' }),
  licenseNotes: opcionalTexto(500), source: opcionalTexto(500),
  allowDownload: booleanoFormulario.default(true),
};
// La fuente es obligatoria salvo para las publicaciones propias de la institución.
const conFuente = (datos) => datos.license === 'institutional_own' || Boolean(datos.source);
export const bookSchema = z.object(camposLibro).strict().refine(conFuente, { message: 'Indica la fuente del libro (sitio o editorial).', path: ['source'] });
export const bookUpdateSchema = z.object(camposLibro).partial().strict().refine((datos) => Object.keys(datos).length > 0, 'No hay cambios.');
export const bookReviewSchema = z.object({ decision: z.enum(['publish', 'reject', 'archive']), note: z.string().trim().max(500).optional() }).strict();
export const booksQuerySchema = z.object({
  q: z.string().trim().max(100).optional(), subject: z.string().trim().max(80).optional(), level: z.string().trim().max(80).optional(),
  language: z.string().trim().max(40).optional(), format: z.enum(['pdf', 'epub']).optional(), license: z.enum(LICENCIAS_LIBRO).optional(),
  offline: z.enum(['true', 'false']).optional().transform((valor) => valor === 'true'),
  status: z.enum(['pending', 'published', 'rejected', 'archived']).optional(),
  sort: z.enum(['recent', 'title', 'popular']).optional(), page: z.coerce.number().int().min(1).max(1000).optional(),
});
export const readingProgressSchema = z.object({
  position: z.string().trim().min(1).max(300), percent: z.number().min(0).max(100).nullable().optional(), updatedAt: z.string().datetime().optional(),
}).strict();
export const readingBeatSchema = z.object({ bookId: id, seconds: z.number().int().min(1).max(120), beatId: z.string().regex(/^[A-Za-z0-9-]{8,40}$/) }).strict();

// Cuentas públicas (Parte J1).
export const publicRegisterSchema = z.object({
  email,
  password: z.string().min(1).max(200),
  displayName: text(120, 2),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe la fecha de nacimiento.').refine((valor) => !Number.isNaN(Date.parse(`${valor}T00:00:00Z`)), 'Fecha no válida.'),
  guardianEmail: z.string().trim().email('Correo de la persona responsable no válido.').max(190).optional().or(z.literal('')),
  acceptTerms: z.boolean(),
  acceptPrivacy: z.boolean(),
  website: z.string().max(200).optional(),
  startedAt: z.number().int(),
}).strict();
export const tokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Enlace no válido.') }).strict();
export const resendVerificationSchema = z.object({ email }).strict();
export const guardianResendSchema = z.object({ guardianEmail: email }).strict();

// Catálogo público (Parte J2).
const fechaCorta = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida.');
export const catalogQuerySchema = z.object({
  q: z.string().trim().max(100).optional(), level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  language: z.string().trim().max(10).optional(), modality: z.enum(['virtual', 'in_person', 'hybrid']).optional(),
  price: z.enum(['free', 'paid']).optional(), page: z.coerce.number().int().min(1).max(1000).default(1),
});
export const audienceSchema = z.object({ audience: z.enum(['internal', 'public']) }).strict();
export const listingSchema = z.object({
  summary: text(300, 10), description: text(8000, 20), objectives: text(4000, 10), targetAudience: text(300, 5),
  requirements: z.string().trim().max(2000).nullable().optional(),
  modality: z.enum(['virtual', 'in_person', 'hybrid']), campusId: id.nullable().optional(),
  language: z.string().trim().min(2).max(10), level: z.enum(['beginner', 'intermediate', 'advanced']),
  selfPaced: z.boolean(), startDate: fechaCorta.nullable().optional(), endDate: fechaCorta.nullable().optional(),
  durationHours: z.number().int().min(1).max(2000).nullable().optional(), capacity: z.number().int().min(1).max(100000).nullable().optional(),
  priceAmount: z.number().min(0).max(100000000), currency: z.enum(['CRC', 'USD']),
  refundPolicy: z.string().trim().max(2000).nullable().optional(),
}).strict().superRefine((datos, ctx) => {
  if (!datos.selfPaced && !datos.startDate) ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'Indica la fecha de inicio o marca «a tu ritmo».' });
  if (datos.startDate && datos.endDate && datos.endDate < datos.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'La fecha de fin es anterior al inicio.' });
  if (datos.priceAmount > 0 && !datos.refundPolicy) ctx.addIssue({ code: 'custom', path: ['refundPolicy'], message: 'Un curso con precio necesita su política de reembolso.' });
});
export const listingReviewSchema = z.object({ decision: z.enum(['publish', 'reject', 'unpublish']), note: z.string().trim().max(500).optional() }).strict();
export const listingModerationSchema = z.object({ action: z.enum(['hide', 'restore']), reason: z.string().trim().max(500).optional() }).strict();
export const listingStatusQuerySchema = z.object({ status: z.enum(['draft', 'pending', 'published', 'rejected', 'hidden']).optional() });

// Pagos (Parte J3).
export const refundRequestSchema = z.object({ reason: text(1000, 10) }).strict();
export const refundDecisionSchema = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(500).optional() }).strict();
export const paymentsQuerySchema = z.object({ status: z.enum(['pending', 'paid', 'failed', 'refunded', 'expired']).optional() });
export const simulatedPaySchema = z.object({ cardNumber: z.string().trim().min(12).max(23) }).strict();

// Búsqueda del catálogo e intereses (Parte J4).
export const catalogSearchSchema = z.object({
  q: z.string().trim().min(2).max(200), level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  modality: z.enum(['virtual', 'in_person', 'hybrid']).optional(), price: z.enum(['free', 'paid']).optional(), language: z.enum(['es', 'en']).optional(),
});
export const interestsSchema = z.object({ interests: z.array(z.string().trim().min(2).max(40)).max(10) }).strict();

// Diagnóstico inicial (Parte J5a).
export const diagnosticConfigSchema = z.object({ enabled: z.boolean(), intro: z.string().trim().max(600).nullable().optional() }).strict();
export const diagnosticQuestionSchema = z.object({
  stem: text(1000, 5), moduleId: id.nullable().optional(),
  options: z.array(z.object({ body: text(500, 1), isCorrect: z.boolean() }).strict()).min(2).max(6),
}).strict();
export const diagnosticImportSchema = z.object({ questionId: id, moduleId: id.nullable().optional() }).strict();
export const diagnosticSubmitSchema = z.object({
  answers: z.array(z.object({ questionId: id, optionId: id }).strict()).max(50).default([]),
  hoursPerWeek: z.number().int().min(1).max(60).nullable().optional(),
  pace: z.enum(['relaxed', 'steady', 'intensive']).nullable().optional(),
  formats: z.array(z.enum(['text', 'video', 'examples', 'summary', 'audio'])).max(5).default([]),
  goals: z.string().trim().max(500).nullable().optional(),
  accessibilityNeeds: z.string().trim().max(500).nullable().optional(),
}).strict();

// Versiones adaptadas de una lección (Parte J5b).
export const adaptationGenerateSchema = z.object({ kind: z.enum(['summary', 'outline', 'examples', 'glossary', 'simpler', 'study_guide', 'exercises']) }).strict();
export const adaptationReviewSchema = z.object({ status: z.enum(['draft', 'approved', 'hidden']) }).strict();


// ---------- Fase 4a: operación y paneles ----------
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida (AAAA-MM-DD).');
export const flagKeySchema = z.string().regex(/^[a-z][a-z0-9_]{2,59}$/, 'Usa minúsculas, números y guiones bajos (3 a 60).');
export const flagSchema = z.object({
  enabled: z.boolean(),
  description: z.string().trim().max(300).optional(),
  institutionId: id.nullable().optional(),
}).strict();
export const ticketSchema = z.object({
  subject: text(160, 4),
  body: text(5000, 10),
  category: z.enum(['access', 'content', 'technical', 'billing', 'other']).optional(),
  priority: z.enum(['low', 'normal', 'high']).optional(),
}).strict();
export const ticketReplySchema = z.object({ body: text(5000), internal: z.boolean().optional() }).strict();
export const ticketUpdateSchema = z.object({
  status: z.enum(['open', 'in_progress', 'waiting', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high']).optional(),
  assigneeId: id.nullable().optional(),
  escalated: z.boolean().optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const findingSchema = z.object({
  title: text(160, 4),
  description: text(5000, 10),
  severity: z.enum(['low', 'medium', 'high']),
  scopeType: z.enum(['institution', 'course', 'user', 'agent', 'other']),
  scopeRef: z.string().trim().max(120).nullable().optional(),
  evidence: z.array(z.object({ auditLogId: id.optional(), note: z.string().trim().max(300).optional() }).strict()).max(20).optional(),
}).strict();
export const findingUpdateSchema = z.object({
  title: text(160, 4).optional(),
  description: text(5000, 10).optional(),
  severity: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['open', 'acknowledged', 'resolved']).optional(),
  response: z.string().trim().max(5000).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const periodSchema = z.object({ name: text(80, 2), startsOn: fecha, endsOn: fecha }).strict();
export const groupSchema = z.object({ name: text(80, 1), periodId: id.nullable().optional() }).strict();
export const groupMembersSchema = z.object({ userIds: z.array(id).min(1).max(200) }).strict();
export const importUsersSchema = z.object({ csv: z.string().min(1).max(200000), confirm: z.boolean().optional() }).strict();

// Fase 4b: espacio personal.
export const focusStartSchema = z.object({
  plannedMinutes: z.number().int().min(5).max(90),
  courseId: id.nullable().optional(),
  label: z.string().trim().max(120).nullable().optional(),
}).strict();
export const focusFinishSchema = z.object({ focusSeconds: z.number().int().min(0).max(5400), completed: z.boolean().optional() }).strict();
export const goalSchema = z.object({
  title: text(160, 3),
  metric: z.enum(['focus_minutes', 'lessons', 'custom']),
  period: z.enum(['week', 'month', 'total']).optional().default('week'),
  target: z.number().int().min(1).max(100000),
  courseId: id.nullable().optional(),
  dueOn: fecha.nullable().optional(),
}).strict();
export const goalUpdateSchema = z.object({
  title: text(160, 3).optional(),
  target: z.number().int().min(1).max(100000).optional(),
  manualProgress: z.number().int().min(0).max(100000).optional(),
  dueOn: fecha.nullable().optional(),
  status: z.enum(['active', 'achieved', 'archived']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const noteSchema = z.object({
  title: text(160, 1),
  body: z.string().max(20000),
  courseId: id.nullable().optional(),
  pinned: z.boolean().optional(),
}).strict();
export const noteUpdateSchema = z.object({
  title: text(160, 1).optional(),
  body: z.string().max(20000).optional(),
  courseId: id.nullable().optional(),
  pinned: z.boolean().optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');

// Fase 5a: aprendiz (recorrido, perfil, diagnóstico, rutas), tarjetas y base personal.
const nivelSchema = z.enum(['beginner', 'intermediate', 'advanced']);
const tema = text(120, 2);
export const onboardingSchema = z.object({ status: z.enum(['in_progress', 'paused', 'completed', 'skipped']), step: z.number().int().min(0).max(50) }).strict();
export const learnerProfileSchema = z.object({
  interests: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  goals: z.string().trim().max(500).optional(),
  level: z.union([nivelSchema, z.literal('')]).optional(),
  language: z.union([z.enum(['es', 'en']), z.literal('')]).optional(),
  weeklyMinutes: z.number().int().min(15).max(3000).nullable().optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const diagnosticStartSchema = z.object({ topic: tema }).strict();
export const diagnosticAnswerSchema = z.object({
  dontKnow: z.boolean().optional(),
  value: z.union([z.number().int(), z.boolean(), z.array(z.number().int()).max(6), z.string().max(1500)]).optional(),
}).strict().refine((data) => data.dontKnow === true || data.value !== undefined, 'Responde o elige «No lo sé».');
export const diagnosticSelfSchema = z.object({ outcome: z.enum(['correct', 'partial', 'incorrect']) }).strict();
export const diagnosticStatusSchema = z.object({ status: z.enum(['paused', 'postponed', 'in_progress', 'abandoned']) }).strict();
export const skillsManualSchema = z.object({
  topic: tema,
  skills: z.array(z.object({ skill: text(80, 2), level: nivelSchema }).strict()).min(1).max(15),
}).strict();
export const routeGenerateSchema = z.object({ topic: tema }).strict();
export const routeCreateSchema = z.object({ title: text(160, 3), topic: tema }).strict();
export const routeUpdateSchema = z.object({ title: text(160, 3).optional(), status: z.enum(['active', 'archived']).optional() }).strict()
  .refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
const minutosPaso = z.number().int().min(5).max(600).nullable();
export const routeStepSchema = z.object({
  kind: z.enum(['lesson', 'exercise', 'project', 'assessment', 'custom']).optional(),
  title: text(200, 3), detail: z.string().trim().max(800).nullable().optional(), minutes: minutosPaso.optional(),
}).strict();
export const routeStepUpdateSchema = z.object({
  title: text(200, 3).optional(), detail: z.string().trim().max(800).nullable().optional(), minutes: minutosPaso.optional(),
  status: z.enum(['pending', 'done', 'skipped']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const routeOrderSchema = z.object({ order: z.array(id).min(1).max(30) }).strict();
export const deckSchema = z.object({ title: text(120, 1), topic: z.string().trim().max(120).nullable().optional() }).strict();
export const deckUpdateSchema = z.object({ title: text(120, 1).optional(), topic: z.string().trim().max(120).nullable().optional() }).strict()
  .refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
const tarjeta = z.object({ front: text(400, 1), back: text(800, 1), aiGenerated: z.boolean().optional() }).strict();
export const cardsSchema = z.object({ cards: z.array(tarjeta).min(1).max(50) }).strict();
export const cardUpdateSchema = z.object({ front: text(400, 1).optional(), back: text(800, 1).optional() }).strict()
  .refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const cardReviewSchema = z.object({ grade: z.number().int().min(1).max(4) }).strict();
export const cardsGenerateSchema = z.object({
  noteId: id.optional(), documentId: id.optional(), text: z.string().trim().max(12000).optional(),
  count: z.number().int().min(1).max(20).optional().default(8),
}).strict().refine((data) => [data.noteId, data.documentId, data.text].filter((valor) => valor !== undefined && valor !== '').length === 1, 'Elige una sola fuente: un apunte, un documento o un texto.');
export const knowledgeTextSchema = z.object({ title: text(160, 1), text: z.string().min(1).max(60000) }).strict();
export const knowledgeAskSchema = z.object({ question: text(500, 3) }).strict();

// ---------- Fase 5b: herramientas de IA del docente y proyectos del aprendiz ----------
export const examGenerateSchema = z.object({
  topicId: id, focus: text(200, 3), count: z.number().int().min(5).max(20).optional().default(10),
  title: z.string().trim().max(180).optional(), passingScore: z.number().int().min(0).max(100).optional(),
}).strict();
const pasoPlan = z.object({
  phase: z.enum(['inicio', 'desarrollo', 'cierre']), minutes: z.number().int().min(1).max(240),
  activity: text(600, 3), purpose: z.string().trim().max(300).nullable().optional(),
}).strict();
const planContenido = z.object({
  objectives: z.array(text(300, 3)).min(1).max(8), sequence: z.array(pasoPlan).min(1).max(15),
  check: text(600, 3), differentiation: z.string().trim().max(600).nullable().optional(),
}).strict();
export const lessonPlanGenerateSchema = z.object({
  topicId: id.nullable().optional(), title: text(180, 3), objectives: z.string().trim().max(800).nullable().optional(),
  minutes: z.number().int().min(15).max(240), notes: z.string().trim().max(600).nullable().optional(),
}).strict();
export const lessonPlanCreateSchema = z.object({
  topicId: id.nullable().optional(), title: text(180, 3), minutes: z.number().int().min(15).max(240), plan: planContenido.optional(),
}).strict();
export const lessonPlanUpdateSchema = z.object({
  topicId: id.nullable().optional(), title: text(180, 3).optional(), minutes: z.number().int().min(15).max(240).optional(),
  plan: planContenido.optional(), status: z.enum(['draft', 'ready']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const lessonFromPlanSchema = z.object({ topicId: id.optional() }).strict();
const nivelRubrica = z.object({ label: text(60, 1), points: z.number().int().min(0).max(1000), descriptor: z.string().trim().max(400).optional().default('') }).strict();
export const rubricSchema = z.object({
  criteria: z.array(z.object({
    name: text(120, 2), description: z.string().trim().max(400).optional().default(''), levels: z.array(nivelRubrica).min(2).max(5),
  }).strict()).min(2).max(8),
  aiGenerated: z.boolean().optional(),
}).strict();
const hito = z.object({ title: text(200, 3), detail: z.string().trim().max(600).nullable().optional(), done: z.boolean().optional() }).strict();
export const projectGenerateSchema = z.object({ topic: text(120, 2), idea: z.string().trim().max(400).nullable().optional() }).strict();
export const projectCreateSchema = z.object({
  topic: text(120, 2), title: text(160, 3), brief: text(2000, 10), deliverable: z.string().trim().max(500).nullable().optional(),
  milestones: z.array(hito).max(15).optional(),
}).strict();
export const projectUpdateSchema = z.object({
  topic: text(120, 2).optional(), title: text(160, 3).optional(), brief: text(2000, 10).optional(),
  deliverable: z.string().trim().max(500).nullable().optional(), milestones: z.array(hito).max(15).optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, 'No hay cambios.');
export const projectMilestoneSchema = z.object({ done: z.boolean() }).strict();
export const projectRouteSchema = z.object({ routeId: id }).strict();

// Fase 6: historial de reuniones y apunte privado de una clase.
export const meetingsQuerySchema = z.object({
  when: z.enum(['all', 'past', 'upcoming']).default('all'),
  courseId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
  withNotes: z.enum(['true', 'false']).optional().transform((valor) => valor === 'true'),
});
export const sessionNoteSchema = z.object({ body: z.string().trim().min(1).max(20000) }).strict();

// Clases en vivo: entrada de invitados por enlace y chat de la clase.
export const guestJoinSchema = z.object({ name: text(60, 2) });
export const chatMessageSchema = z.object({ body: text(1000) });
export const chatAttendSchema = z.union([z.object({ messageId: id }).strict(), z.object({ all: z.literal(true) }).strict()]);
