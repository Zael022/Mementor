import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Parte J5a: diagnóstico inicial del curso (conocimientos previos sin nota, preferencias y plan sugerido).
const id = { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

export const CourseDiagnostic = sequelize.define('CourseDiagnostic', {
  id, courseId: ref(), enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  intro: { type: DataTypes.STRING(600), allowNull: true }, updatedBy: ref(true),
}, { tableName: 'course_diagnostics', underscored: true });

export const DiagnosticQuestion = sequelize.define('DiagnosticQuestion', {
  id, courseId: ref(), moduleId: ref(true), sourceQuestionId: ref(true),
  stem: { type: DataTypes.STRING(1000), allowNull: false }, position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
}, { tableName: 'diagnostic_questions', underscored: true });

export const DiagnosticOption = sequelize.define('DiagnosticOption', {
  id, questionId: ref(), body: { type: DataTypes.STRING(500), allowNull: false },
  isCorrect: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
}, { tableName: 'diagnostic_options', underscored: true });

export const DiagnosticResponse = sequelize.define('DiagnosticResponse', {
  id, courseId: ref(), userId: ref(), skipped: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  answersJson: { type: DataTypes.TEXT, allowNull: true }, moduleScoresJson: { type: DataTypes.TEXT, allowNull: true },
  hoursPerWeek: { type: DataTypes.INTEGER, allowNull: true }, pace: { type: DataTypes.ENUM('relaxed', 'steady', 'intensive'), allowNull: true },
  formatsJson: { type: DataTypes.TEXT, allowNull: true }, goals: { type: DataTypes.STRING(500), allowNull: true },
  accessibilityNeeds: { type: DataTypes.STRING(500), allowNull: true }, planJson: { type: DataTypes.TEXT, allowNull: true },
  completedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'diagnostic_responses', underscored: true });

// Parte J5b: versión complementaria de una lección generada con IA a partir del material del docente.
export const LessonAdaptation = sequelize.define('LessonAdaptation', {
  id, lessonId: ref(), kind: { type: DataTypes.ENUM('summary', 'outline', 'examples', 'glossary', 'simpler', 'study_guide', 'exercises'), allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false }, citationsJson: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'approved', 'hidden'), allowNull: false, defaultValue: 'draft' },
  sourceHash: { type: DataTypes.STRING(64), allowNull: false }, promptVersion: { type: DataTypes.STRING(80), allowNull: false },
  model: { type: DataTypes.STRING(120), allowNull: true }, generatedBy: ref(true), generatedAt: { type: DataTypes.DATE, allowNull: false },
  reviewedBy: ref(true), reviewedAt: { type: DataTypes.DATE, allowNull: true }, views: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'lesson_adaptations', underscored: true });
