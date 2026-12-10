import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Fase 5b: planes de clase (40) y rúbricas (42) del docente. Lo que propone la IA queda en borrador.
const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

export const LessonPlan = sequelize.define('LessonPlan', {
  id: id(), courseId: ref(), topicId: ref(true), authorId: ref(), lessonId: ref(true),
  title: { type: DataTypes.STRING(180), allowNull: false },
  minutes: { type: DataTypes.SMALLINT, allowNull: false },
  planJson: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'ready'), allowNull: false, defaultValue: 'draft' },
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'lesson_plans', underscored: true });

export const Rubric = sequelize.define('Rubric', {
  id: id(), assignmentId: ref(),
  criteriaJson: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'approved'), allowNull: false, defaultValue: 'draft' },
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  createdBy: ref(true), approvedBy: ref(true),
  approvedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'rubrics', underscored: true });
