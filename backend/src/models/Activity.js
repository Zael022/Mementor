import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = () => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull: false });

// Tiempo activo por estudiante, curso y día (Parte B). Agregado: nunca eventos crudos ni contenido.
export const LearningActivityDaily = sequelize.define('LearningActivityDaily', {
  id: id(),
  institutionId: ref(),
  courseId: ref(),
  studentId: ref(),
  day: { type: DataTypes.DATEONLY, allowNull: false },
  activeSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastBeatAt: { type: DataTypes.DATE(3), allowNull: true },
  lastBeatId: { type: DataTypes.STRING(40), allowNull: true },
}, { tableName: 'learning_activity_daily', underscored: true });

// Tiempo activo en cada lección por día.
export const LessonActivityDaily = sequelize.define('LessonActivityDaily', {
  id: id(),
  courseId: ref(),
  lessonId: ref(),
  studentId: ref(),
  day: { type: DataTypes.DATEONLY, allowNull: false },
  activeSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'lesson_activity_daily', underscored: true });
