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
