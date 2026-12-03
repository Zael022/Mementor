import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const CourseGradeClosure = sequelize.define('CourseGradeClosure', {
  courseId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  policyJson: { type: DataTypes.JSON, allowNull: false },
  closedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  closedAt: { type: DataTypes.DATE, allowNull: false },
}, { tableName: 'course_grade_closures', underscored: true });

export const CourseGradeSnapshot = sequelize.define('CourseGradeSnapshot', {
  courseId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  studentId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  gradeJson: { type: DataTypes.JSON, allowNull: false },
}, { tableName: 'course_grade_snapshots', underscored: true });
