import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const CatalogPreference = sequelize.define('CatalogPreference', {
  userId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  status: { type: DataTypes.ENUM('pending', 'skipped', 'completed'), allowNull: false, defaultValue: 'pending' },
  answersJson: { type: DataTypes.JSON, allowNull: true },
}, { tableName: 'catalog_preferences', underscored: true });
