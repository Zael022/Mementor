import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Biblioteca virtual (Parte G).
const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

export const LICENCIAS = ['public_domain', 'cc0', 'cc_by', 'cc_by_sa', 'cc_by_nc', 'cc_by_nc_sa', 'cc_by_nd', 'cc_by_nc_nd', 'open_textbook', 'institutional_own', 'institutional_license'];

export const LibraryBook = sequelize.define('LibraryBook', {
  id: id(), institutionId: ref(),
  title: { type: DataTypes.STRING(200), allowNull: false },
  authors: { type: DataTypes.STRING(300), allowNull: false },
  subject: { type: DataTypes.STRING(80), allowNull: true },
  level: { type: DataTypes.STRING(80), allowNull: true },
  language: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'Español' },
  year: { type: DataTypes.SMALLINT, allowNull: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  format: { type: DataTypes.ENUM('pdf', 'epub'), allowNull: false },
  fileStoredName: { type: DataTypes.STRING(64), allowNull: false },
  fileName: { type: DataTypes.STRING(255), allowNull: false },
  sizeBytes: { type: DataTypes.BIGINT, allowNull: false, get() { return Number(this.getDataValue('sizeBytes')); } },
  coverStoredName: { type: DataTypes.STRING(64), allowNull: true },
  license: { type: DataTypes.ENUM(...LICENCIAS), allowNull: false },
  licenseNotes: { type: DataTypes.STRING(500), allowNull: true },
  source: { type: DataTypes.STRING(500), allowNull: true },
  allowDownload: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  status: { type: DataTypes.ENUM('pending', 'published', 'rejected', 'archived'), allowNull: false, defaultValue: 'pending' },
  submittedBy: ref(true),
  reviewedBy: ref(true),
  reviewedAt: { type: DataTypes.DATE, allowNull: true },
  reviewNote: { type: DataTypes.STRING(500), allowNull: true },
  readCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  downloadCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'library_books', underscored: true });

export const LibraryCourseReading = sequelize.define('LibraryCourseReading', {
  id: id(), bookId: ref(), courseId: ref(), assignedBy: ref(true),
}, { tableName: 'library_course_readings', underscored: true });

export const LibraryReadingProgress = sequelize.define('LibraryReadingProgress', {
  id: id(), userId: ref(), bookId: ref(),
  position: { type: DataTypes.STRING(300), allowNull: false },
  percent: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
}, { tableName: 'library_reading_progress', underscored: true });

export const LibraryReadingDaily = sequelize.define('LibraryReadingDaily', {
  id: id(), studentId: ref(), courseId: ref(true),
  scopeKey: { type: DataTypes.STRING(30), allowNull: false },
  day: { type: DataTypes.DATEONLY, allowNull: false },
  readingSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastBeatId: { type: DataTypes.STRING(40), allowNull: true },
  lastBeatAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'library_reading_daily', underscored: true });
