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
}, { tableName: 'institutions', underscored: true });
