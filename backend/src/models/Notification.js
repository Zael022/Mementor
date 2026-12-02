import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = () => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull: false });
const CATEGORIAS = ['publications', 'dates', 'grades', 'classes'];

// Aviso por correo pendiente o enviado (Parte F). Una fila por persona y evento; la llave única evita duplicados.
export const NotificationOutbox = sequelize.define('NotificationOutbox', {
  id: id(),
  institutionId: ref(),
  courseId: ref(),
  userId: ref(),
  category: { type: DataTypes.ENUM(...CATEGORIAS), allowNull: false },
  event: { type: DataTypes.STRING(40), allowNull: false },
  itemType: { type: DataTypes.STRING(30), allowNull: false },
  itemId: ref(),
  title: { type: DataTypes.STRING(200), allowNull: false },
  linkPath: { type: DataTypes.STRING(300), allowNull: false },
  dedupeKey: { type: DataTypes.STRING(191), allowNull: false, unique: true },
  status: { type: DataTypes.ENUM('pending', 'sent', 'failed', 'not_configured', 'skipped'), allowNull: false, defaultValue: 'pending' },
  attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  availableAt: { type: DataTypes.DATE, allowNull: false },
  sentAt: { type: DataTypes.DATE, allowNull: true },
  lastError: { type: DataTypes.STRING(200), allowNull: true },
}, { tableName: 'notification_outbox', underscored: true });

// Enlace de baja de una categoría: se guarda solo el hash y sirve una sola vez.
export const NotificationUnsubscribeToken = sequelize.define('NotificationUnsubscribeToken', {
  id: id(),
  userId: ref(),
  category: { type: DataTypes.ENUM(...CATEGORIAS), allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  usedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'notification_unsubscribe_tokens', underscored: true });
