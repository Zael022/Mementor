import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Parte J2: ficha pública de un curso en el catálogo. El docente la propone y la administración la publica.
export const CatalogListing = sequelize.define('CatalogListing', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  courseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  institutionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'pending', 'published', 'rejected', 'hidden'), allowNull: false, defaultValue: 'draft' },
  summary: { type: DataTypes.STRING(300), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false },
  objectives: { type: DataTypes.TEXT, allowNull: false },
  targetAudience: { type: DataTypes.STRING(300), allowNull: false },
  requirements: { type: DataTypes.TEXT, allowNull: true },
  modality: { type: DataTypes.ENUM('virtual', 'in_person', 'hybrid'), allowNull: false, defaultValue: 'virtual' },
  campusId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  language: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'es' },
  level: { type: DataTypes.ENUM('beginner', 'intermediate', 'advanced'), allowNull: false, defaultValue: 'beginner' },
  selfPaced: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  startDate: { type: DataTypes.DATEONLY, allowNull: true },
  endDate: { type: DataTypes.DATEONLY, allowNull: true },
  durationHours: { type: DataTypes.INTEGER, allowNull: true },
  capacity: { type: DataTypes.INTEGER, allowNull: true },
  priceAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  currency: { type: DataTypes.ENUM('CRC', 'USD'), allowNull: false, defaultValue: 'CRC' },
  refundPolicy: { type: DataTypes.TEXT, allowNull: true },
  submittedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  submittedAt: { type: DataTypes.DATE, allowNull: true },
  reviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  reviewedAt: { type: DataTypes.DATE, allowNull: true },
  reviewNote: { type: DataTypes.STRING(500), allowNull: true },
  hiddenBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  hiddenAt: { type: DataTypes.DATE, allowNull: true },
  hiddenReason: { type: DataTypes.STRING(500), allowNull: true },
  publishedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'catalog_listings', underscored: true });

// Parte J4: uso de la búsqueda con IA (sin el texto buscado), caché de 24 h y términos sin resultados (agregados).
export const CatalogAiSearch = sequelize.define('CatalogAiSearch', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  cacheHit: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'catalog_ai_searches', underscored: true, updatedAt: false });

export const CatalogSearchCache = sequelize.define('CatalogSearchCache', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  cacheKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  resultJson: { type: DataTypes.TEXT, allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
}, { tableName: 'catalog_search_cache', underscored: true, updatedAt: false });

export const CatalogSearchMiss = sequelize.define('CatalogSearchMiss', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  term: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  lastSeenAt: { type: DataTypes.DATE, allowNull: false },
}, { tableName: 'catalog_search_misses', underscored: true });
