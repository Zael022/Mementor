import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Representa a las personas que usan la plataforma.
export const User = sequelize.define('User', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  institutionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  email: { type: DataTypes.STRING(190), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(255), allowNull: true },
  displayName: { type: DataTypes.STRING(120), allowNull: false },
  // Código del rol (llave foránea al catálogo roles).
  role: {
    type: DataTypes.STRING(30),
    allowNull: false,
    validate: { isIn: [['platform_admin', 'institution_admin', 'teacher', 'student', 'auditor', 'learner']] },
  },
  status: { type: DataTypes.ENUM('invited', 'active', 'disabled'), allowNull: false, defaultValue: 'invited' },
  // Cuenta de prueba: solo entra con DEMO_MODE encendido.
  isDemo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  invitationTokenHash: { type: DataTypes.CHAR(64), allowNull: true },
  invitationExpiresAt: { type: DataTypes.DATE, allowNull: true },
  failedLoginCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lockedUntil: { type: DataTypes.DATE, allowNull: true },
  firstName: { type: DataTypes.STRING(80), allowNull: true },
  lastName: { type: DataTypes.STRING(80), allowNull: true },
  phone: { type: DataTypes.STRING(30), allowNull: true },
  bio: { type: DataTypes.STRING(500), allowNull: true },
  avatarFile: { type: DataTypes.STRING(64), allowNull: true },
  avatarUpdatedAt: { type: DataTypes.DATE, allowNull: true },
  anonymizedAt: { type: DataTypes.DATE, allowNull: true },
  // Parte J1: cuentas públicas. La fecha de nacimiento solo se usa para la regla de edad.
  birthDate: { type: DataTypes.DATEONLY, allowNull: true },
  emailVerifiedAt: { type: DataTypes.DATE, allowNull: true },
  guardianStatus: { type: DataTypes.ENUM('not_required', 'pending', 'approved'), allowNull: true },
  publicSignup: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // Parte J4: temas que la persona declara («Me interesa»), como lista JSON. Opcional.
  learningInterests: { type: DataTypes.TEXT, allowNull: true },
  // Cuenta de revisión: id de la cuenta principal del grupo (una cuenta por rol de la misma persona).
  reviewerGroupId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
}, { tableName: 'users', underscored: true });

// Enlace de un solo uso para confirmar el correo de una cuenta pública.
export const EmailVerification = sequelize.define('EmailVerification', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  usedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'email_verifications', underscored: true });

// Consentimiento de la persona responsable de un menor de 13 a 17 años.
export const GuardianConsent = sequelize.define('GuardianConsent', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  guardianEmail: { type: DataTypes.STRING(190), allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  approvedAt: { type: DataTypes.DATE, allowNull: true },
  policyVersion: { type: DataTypes.STRING(20), allowNull: false },
}, { tableName: 'guardian_consents', underscored: true });

// Catálogo de roles del sistema.
export const Role = sequelize.define('Role', {
  code: { type: DataTypes.STRING(30), primaryKey: true },
  name: { type: DataTypes.STRING(80), allowNull: false },
  description: { type: DataTypes.STRING(255), allowNull: false },
}, { tableName: 'roles', underscored: true });
