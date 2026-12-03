import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });
export const CATEGORIAS_GRAVES = ['threat_violence', 'harassment', 'discrimination', 'sexual', 'self_harm', 'personal_data', 'academic_fraud', 'other'];

// Retroalimentación de una clase (Parte C). No guarda al autor: va en ClassFeedbackAuthor, protegida.
export const ClassFeedback = sequelize.define('ClassFeedback', {
  id: id(), institutionId: ref(), courseId: ref(), sessionId: ref(true), lessonId: ref(true),
  rating: { type: DataTypes.TINYINT, allowNull: true },
  categories: { type: DataTypes.JSON, allowNull: false },
  videoSecond: { type: DataTypes.INTEGER, allowNull: true },
  partText: { type: DataTypes.STRING(200), allowNull: true },
  comment: { type: DataTypes.STRING(1000), allowNull: true },
  editableUntil: { type: DataTypes.DATE, allowNull: false },
  hiddenAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'class_feedback', underscored: true });

export const ClassFeedbackAuthor = sequelize.define('ClassFeedbackAuthor', {
  id: id(), feedbackId: ref(), studentId: ref(), targetKey: { type: DataTypes.STRING(24), allowNull: false },
}, { tableName: 'class_feedback_authors', underscored: true });

// Salas separadas: estudiantes (de la institución o de un curso) y docentes (de la institución).
export const ForumRoom = sequelize.define('ForumRoom', {
  id: id(), institutionId: ref(), courseId: ref(true),
  audience: { type: DataTypes.ENUM('students', 'teachers', 'learners'), allowNull: false },
  roomKey: { type: DataTypes.STRING(40), allowNull: false, unique: true },
}, { tableName: 'forum_rooms', underscored: true });

export const ForumTopic = sequelize.define('ForumTopic', {
  id: id(), roomId: ref(), authorId: ref(),
  title: { type: DataTypes.STRING(160), allowNull: false },
  lastPostAt: { type: DataTypes.DATE, allowNull: false },
}, { tableName: 'forum_topics', underscored: true });

export const ForumPost = sequelize.define('ForumPost', {
  id: id(), topicId: ref(), roomId: ref(), authorId: ref(),
  body: { type: DataTypes.TEXT, allowNull: false },
  editedAt: { type: DataTypes.DATE, allowNull: true },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
  hiddenAt: { type: DataTypes.DATE, allowNull: true },
  hiddenBy: ref(true),
}, { tableName: 'forum_posts', underscored: true });

export const ForumReaction = sequelize.define('ForumReaction', {
  id: id(), postId: ref(), userId: ref(),
}, { tableName: 'forum_reactions', underscored: true });

export const ForumModerator = sequelize.define('ForumModerator', {
  id: id(), institutionId: ref(), userId: ref(),
  audience: { type: DataTypes.ENUM('students', 'teachers'), allowNull: false },
  designatedBy: ref(true),
}, { tableName: 'forum_moderators', underscored: true });

export const ForumSanction = sequelize.define('ForumSanction', {
  id: id(), institutionId: ref(), userId: ref(),
  kind: { type: DataTypes.ENUM('warning', 'suspension'), allowNull: false },
  until: { type: DataTypes.DATE, allowNull: true },
  note: { type: DataTypes.STRING(500), allowNull: true },
  seenAt: { type: DataTypes.DATE, allowNull: true },
  createdBy: ref(true),
}, { tableName: 'forum_sanctions', underscored: true });

// Alerta grave: la dirección ve categoría, fecha y lugar; el contenido solo al abrirla con motivo (auditado).
export const SafetyAlert = sequelize.define('SafetyAlert', {
  id: id(), institutionId: ref(),
  source: { type: DataTypes.ENUM('report', 'automatic', 'moderation'), allowNull: false },
  category: { type: DataTypes.ENUM(...CATEGORIAS_GRAVES), allowNull: false },
  urgent: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  targetType: { type: DataTypes.ENUM('forum_post', 'class_feedback'), allowNull: false },
  targetId: ref(),
  placeLabel: { type: DataTypes.STRING(200), allowNull: false },
  reporterId: ref(true),
  reportReason: { type: DataTypes.STRING(500), allowNull: true },
  status: { type: DataTypes.ENUM('open', 'in_review', 'closed'), allowNull: false, defaultValue: 'open' },
  openedBy: ref(true),
  openedAt: { type: DataTypes.DATE, allowNull: true },
  closedBy: ref(true),
  closedAt: { type: DataTypes.DATE, allowNull: true },
  closingNote: { type: DataTypes.STRING(500), allowNull: true },
}, { tableName: 'safety_alerts', underscored: true });
