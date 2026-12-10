import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { registrarPublicacion } from './publicacion.js';

// Cada atributo necesita su propio objeto de definición.
const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = () => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull: false });

// Representa un cuestionario de un curso.
export const Assessment = sequelize.define('Assessment', {
  id: id(),
  courseId: ref(),
  topicId: ref(),
  title: { type: DataTypes.STRING(180), allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'published', 'closed'), allowNull: false, defaultValue: 'draft' },
  passingScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 60 },
  maxAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
  publishedAt: { type: DataTypes.DATE, allowNull: true },
  // Parte H: control de salida de pestaña (apagado por defecto).
  exitMode: { type: DataTypes.ENUM('off', 'log', 'penalize', 'penalize_finish'), allowNull: false, defaultValue: 'off' },
  exitToleranceSeconds: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 3 },
  exitScale: { type: DataTypes.JSON, allowNull: true },
  exitFullscreen: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  exitPenaltyCapPct: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 50 },
  // Fase 5b (39): examen propuesto por la IA; no se publica hasta que el docente confirma su revisión.
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  aiReviewedAt: { type: DataTypes.DATE, allowNull: true },
  aiReviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
}, { tableName: 'assessments', underscored: true });
registrarPublicacion(Assessment, ['published', 'closed']);

// Representa una pregunta de opción múltiple.
export const Question = sequelize.define('Question', {
  id: id(),
  assessmentId: ref(),
  topicId: ref(),
  stem: { type: DataTypes.TEXT, allowNull: false },
  explanation: { type: DataTypes.TEXT, allowNull: true },
  points: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  // Fuentes del curso que respaldan una pregunta generada con IA (solo las ve el personal).
  citationsJson: { type: DataTypes.TEXT, allowNull: true },
}, { tableName: 'questions', underscored: true });

// Guarda cada opción; la clave correcta nunca sale del backend antes de tiempo.
export const QuestionOption = sequelize.define('QuestionOption', {
  id: id(),
  questionId: ref(),
  body: { type: DataTypes.STRING(500), allowNull: false },
  isCorrect: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
}, { tableName: 'question_options', underscored: true });

// Registra cada intento de un estudiante.
export const AssessmentAttempt = sequelize.define('AssessmentAttempt', {
  id: id(),
  assessmentId: ref(),
  studentId: ref(),
  status: { type: DataTypes.ENUM('in_progress', 'submitted'), allowNull: false, defaultValue: 'in_progress' },
  scorePct: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
  earnedPoints: { type: DataTypes.INTEGER, allowNull: true },
  totalPoints: { type: DataTypes.INTEGER, allowNull: true },
  submittedAt: { type: DataTypes.DATE, allowNull: true },
  // Parte H: la penalización (porcentaje de la nota) va aparte; la nota final = nota × (1 − penalización).
  penaltyPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  finalScorePct: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
  finishedByExits: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  rulesAcceptedAt: { type: DataTypes.DATE, allowNull: true },
  lastBeatAt: { type: DataTypes.DATE, allowNull: true },
  reopenedUntil: { type: DataTypes.DATE, allowNull: true },
  draftAnswers: { type: DataTypes.JSON, allowNull: true },
  exitJustification: { type: DataTypes.STRING(1000), allowNull: true },
  exitsConfirmedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'assessment_attempts', underscored: true });

// Cada salida informada por el navegador; el servidor decide si cuenta y su consecuencia.
export const AttemptExit = sequelize.define('AttemptExit', {
  id: id(),
  attemptId: ref(),
  clientEventId: { type: DataTypes.STRING(40), allowNull: false },
  kind: { type: DataTypes.ENUM('hidden', 'blur', 'fullscreen', 'gap', 'offline'), allowNull: false },
  startedAt: { type: DataTypes.DATE, allowNull: false },
  durationSeconds: { type: DataTypes.INTEGER, allowNull: false },
  counted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  notCountedReason: { type: DataTypes.ENUM('tolerance', 'exempt', 'offline'), allowNull: true },
  consequence: { type: DataTypes.ENUM('none', 'warning', 'penalty', 'finish'), allowNull: false, defaultValue: 'none' },
  penaltyPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  voidedAt: { type: DataTypes.DATE, allowNull: true },
  voidedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  voidReason: { type: DataTypes.STRING(500), allowNull: true },
}, { tableName: 'attempt_exits', underscored: true });

// Excepciones por estudiante (por ejemplo, tecnologías de apoyo que cambian el foco).
export const AssessmentExitExemption = sequelize.define('AssessmentExitExemption', {
  id: id(),
  assessmentId: ref(),
  studentId: ref(),
  kind: { type: DataTypes.ENUM('exempt', 'extra_tolerance'), allowNull: false },
  toleranceSeconds: { type: DataTypes.SMALLINT, allowNull: true },
  note: { type: DataTypes.STRING(300), allowNull: true },
  createdBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
}, { tableName: 'assessment_exit_exemptions', underscored: true });

// Guarda la respuesta dada a cada pregunta.
export const AttemptAnswer = sequelize.define('AttemptAnswer', {
  id: id(),
  attemptId: ref(),
  questionId: ref(),
  selectedOptionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  isCorrect: { type: DataTypes.BOOLEAN, allowNull: false },
  earnedPoints: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'attempt_answers', underscored: true });
