import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Fase 4a: operación de la plataforma y paneles por rol.
const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

export const FeatureFlag = sequelize.define('FeatureFlag', {
  id: id(),
  flagKey: { type: DataTypes.STRING(60), allowNull: false },
  description: { type: DataTypes.STRING(300), allowNull: true },
  enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  institutionId: ref(true),
  updatedBy: ref(true),
}, { tableName: 'feature_flags', underscored: true });

export const SupportTicket = sequelize.define('SupportTicket', {
  id: id(),
  institutionId: ref(true),
  requesterId: ref(),
  assigneeId: ref(true),
  subject: { type: DataTypes.STRING(160), allowNull: false },
  category: { type: DataTypes.ENUM('access', 'content', 'technical', 'billing', 'other'), allowNull: false, defaultValue: 'other' },
  priority: { type: DataTypes.ENUM('low', 'normal', 'high'), allowNull: false, defaultValue: 'normal' },
  status: { type: DataTypes.ENUM('open', 'in_progress', 'waiting', 'resolved', 'closed'), allowNull: false, defaultValue: 'open' },
  escalated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  resolvedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'support_tickets', underscored: true });

export const SupportTicketMessage = sequelize.define('SupportTicketMessage', {
  id: id(),
  ticketId: ref(),
  authorId: ref(),
  body: { type: DataTypes.TEXT, allowNull: false },
  internal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'support_ticket_messages', underscored: true });

export const AuditFinding = sequelize.define('AuditFinding', {
  id: id(),
  institutionId: ref(),
  auditorId: ref(),
  title: { type: DataTypes.STRING(160), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false },
  severity: { type: DataTypes.ENUM('low', 'medium', 'high'), allowNull: false, defaultValue: 'medium' },
  status: { type: DataTypes.ENUM('open', 'acknowledged', 'resolved'), allowNull: false, defaultValue: 'open' },
  scopeType: { type: DataTypes.ENUM('institution', 'course', 'user', 'agent', 'other'), allowNull: false },
  scopeRef: { type: DataTypes.STRING(120), allowNull: true },
  evidenceJson: { type: DataTypes.JSON, allowNull: true },
  response: { type: DataTypes.TEXT, allowNull: true },
  respondedBy: ref(true),
}, { tableName: 'audit_findings', underscored: true });

export const AcademicPeriod = sequelize.define('AcademicPeriod', {
  id: id(),
  institutionId: ref(),
  name: { type: DataTypes.STRING(80), allowNull: false },
  startsOn: { type: DataTypes.DATEONLY, allowNull: false },
  endsOn: { type: DataTypes.DATEONLY, allowNull: false },
}, { tableName: 'academic_periods', underscored: true });

export const StudentGroup = sequelize.define('StudentGroup', {
  id: id(),
  institutionId: ref(),
  periodId: ref(true),
  name: { type: DataTypes.STRING(80), allowNull: false },
}, { tableName: 'student_groups', underscored: true });

export const StudentGroupMember = sequelize.define('StudentGroupMember', {
  id: id(),
  groupId: ref(),
  userId: ref(),
}, { tableName: 'student_group_members', underscored: true });

// Fase 4b: espacio personal (Pomodoro, metas y apuntes). Solo los ve su dueño.
export const FocusSession = sequelize.define('FocusSession', {
  id: id(),
  userId: ref(),
  courseId: ref(true),
  label: { type: DataTypes.STRING(120), allowNull: true },
  plannedMinutes: { type: DataTypes.INTEGER, allowNull: false },
  focusSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  startedAt: { type: DataTypes.DATE, allowNull: false },
  endedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'focus_sessions', underscored: true });

export const LearnerGoal = sequelize.define('LearnerGoal', {
  id: id(),
  userId: ref(),
  courseId: ref(true),
  title: { type: DataTypes.STRING(160), allowNull: false },
  metric: { type: DataTypes.ENUM('focus_minutes', 'lessons', 'custom'), allowNull: false },
  period: { type: DataTypes.ENUM('week', 'month', 'total'), allowNull: false, defaultValue: 'week' },
  target: { type: DataTypes.INTEGER, allowNull: false },
  manualProgress: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  dueOn: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM('active', 'achieved', 'archived'), allowNull: false, defaultValue: 'active' },
  achievedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'learner_goals', underscored: true });

export const PersonalNote = sequelize.define('PersonalNote', {
  id: id(),
  userId: ref(),
  courseId: ref(true),
  title: { type: DataTypes.STRING(160), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: false },
  pinned: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // Fase 6 (15): apunte de una clase en vivo; solo lo ve quien lo escribe.
  sessionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
}, { tableName: 'personal_notes', underscored: true });
