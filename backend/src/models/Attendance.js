import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

// Pase de lista oficial (Parte I): un registro por estudiante y clase.
export const AttendanceRecord = sequelize.define('AttendanceRecord', {
  id: id(),
  institutionId: ref(),
  courseId: ref(),
  sessionId: ref(true),
  rollKey: { type: DataTypes.STRING(24), allowNull: false },
  classDate: { type: DataTypes.DATEONLY, allowNull: false },
  studentId: ref(),
  status: { type: DataTypes.ENUM('present', 'late', 'absent'), allowNull: false },
  lateMinutes: { type: DataTypes.SMALLINT, allowNull: true },
  note: { type: DataTypes.STRING(300), allowNull: true },
  recordedBy: ref(),
}, { tableName: 'attendance_records', underscored: true });

// Justificación de una ausencia o tardía con su comprobante (dato sensible: puede traer información de salud).
export const AttendanceJustification = sequelize.define('AttendanceJustification', {
  id: id(),
  recordId: ref(),
  courseId: ref(),
  studentId: ref(),
  reason: { type: DataTypes.STRING(500), allowNull: false },
  fileName: { type: DataTypes.STRING(200), allowNull: true },
  storedName: { type: DataTypes.STRING(120), allowNull: true },
  mimeType: { type: DataTypes.STRING(120), allowNull: true },
  sizeBytes: { type: DataTypes.INTEGER, allowNull: true },
  status: { type: DataTypes.ENUM('pending', 'accepted', 'rejected'), allowNull: false, defaultValue: 'pending' },
  submittedAt: { type: DataTypes.DATE, allowNull: false },
  reviewedAt: { type: DataTypes.DATE, allowNull: true },
  reviewedBy: ref(true),
  rejectionReason: { type: DataTypes.STRING(500), allowNull: true },
  filePurgedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'attendance_justifications', underscored: true });
