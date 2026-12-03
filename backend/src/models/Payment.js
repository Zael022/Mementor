import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Parte J3: pago de un curso del catálogo. Sin datos de tarjeta: solo monto, estado y referencia del proveedor.
export const Payment = sequelize.define('Payment', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  publicId: { type: DataTypes.STRING(32), allowNull: false, unique: true },
  listingId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  courseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  institutionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  payerEmail: { type: DataTypes.STRING(254), allowNull: true },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  currency: { type: DataTypes.ENUM('CRC', 'USD'), allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'paid', 'failed', 'refunded', 'expired'), allowNull: false, defaultValue: 'pending' },
  provider: { type: DataTypes.STRING(20), allowNull: false },
  providerRef: { type: DataTypes.STRING(80), allowNull: false, unique: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  paidAt: { type: DataTypes.DATE, allowNull: true },
  failureReason: { type: DataTypes.STRING(120), allowNull: true },
  refundedAt: { type: DataTypes.DATE, allowNull: true },
  refundReason: { type: DataTypes.STRING(500), allowNull: true },
  receiptNumber: { type: DataTypes.STRING(30), allowNull: true, unique: true },
}, { tableName: 'payments', underscored: true });

export const PaymentEvent = sequelize.define('PaymentEvent', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  paymentId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  provider: { type: DataTypes.STRING(20), allowNull: false },
  eventId: { type: DataTypes.STRING(80), allowNull: false },
  type: { type: DataTypes.STRING(40), allowNull: false },
  outcome: { type: DataTypes.STRING(40), allowNull: false },
}, { tableName: 'payment_events', underscored: true, updatedAt: false });

export const RefundRequest = sequelize.define('RefundRequest', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  paymentId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  reason: { type: DataTypes.STRING(1000), allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'approved', 'rejected'), allowNull: false, defaultValue: 'pending' },
  decidedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  decidedAt: { type: DataTypes.DATE, allowNull: true },
  decisionNote: { type: DataTypes.STRING(500), allowNull: true },
}, { tableName: 'refund_requests', underscored: true });
