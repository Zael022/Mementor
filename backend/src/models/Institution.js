import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Representa cada institución académica.
export const Institution = sequelize.define('Institution', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(150), allowNull: false },
  slug: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  status: { type: DataTypes.ENUM('active', 'inactive'), allowNull: false, defaultValue: 'active' },
  maxDocuments: { type: DataTypes.INTEGER, allowNull: true },
  aiDailyQuestionLimit: { type: DataTypes.INTEGER, allowNull: true },
  // Días hábiles para justificar una ausencia o tardía (Parte I).
  justificationDays: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 5 },
  // Protocolo de la institución ante alertas urgentes (Parte C), por ejemplo el del oficial del MEP.
  safetyProtocol: { type: DataTypes.TEXT, allowNull: true },
  gradeScale: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10 },
  gradeRounding: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'unit' },
  gradePassingPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 70 },
}, { tableName: 'institutions', underscored: true });
