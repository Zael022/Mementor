import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

// Fase 5a: recorrido, perfil, diagnóstico, rutas, tarjetas y base personal del aprendiz.
const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });
const NIVELES = ['beginner', 'intermediate', 'advanced'];

export const OnboardingState = sequelize.define('OnboardingState', {
  id: id(), userId: ref(),
  tourKey: { type: DataTypes.STRING(40), allowNull: false },
  version: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.ENUM('in_progress', 'paused', 'completed', 'skipped'), allowNull: false },
  step: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  finishedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'onboarding_states', underscored: true });

export const LearnerProfile = sequelize.define('LearnerProfile', {
  userId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  goals: { type: DataTypes.STRING(500), allowNull: true },
  level: { type: DataTypes.ENUM(...NIVELES), allowNull: true },
  language: { type: DataTypes.STRING(10), allowNull: true },
  weeklyMinutes: { type: DataTypes.INTEGER, allowNull: true },
}, { tableName: 'learner_profiles', underscored: true });

export const LearnerDiagnostic = sequelize.define('LearnerDiagnostic', {
  id: id(), userId: ref(),
  topic: { type: DataTypes.STRING(120), allowNull: false },
  status: { type: DataTypes.ENUM('in_progress', 'paused', 'postponed', 'completed', 'abandoned'), allowNull: false, defaultValue: 'in_progress' },
  startDifficulty: { type: DataTypes.SMALLINT, allowNull: false },
  currentDifficulty: { type: DataTypes.SMALLINT, allowNull: false },
  maxQuestions: { type: DataTypes.SMALLINT, allowNull: false },
  answered: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  summaryJson: { type: DataTypes.TEXT, allowNull: true },
  model: { type: DataTypes.STRING(120), allowNull: true },
  promptVersion: { type: DataTypes.STRING(80), allowNull: true },
  completedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'learner_diagnostics', underscored: true });

export const LearnerDiagnosticItem = sequelize.define('LearnerDiagnosticItem', {
  id: id(), diagnosticId: ref(),
  position: { type: DataTypes.INTEGER, allowNull: true },
  type: { type: DataTypes.ENUM('single', 'multiple', 'true_false', 'open'), allowNull: false },
  difficulty: { type: DataTypes.SMALLINT, allowNull: false },
  skill: { type: DataTypes.STRING(80), allowNull: false },
  stem: { type: DataTypes.STRING(600), allowNull: false },
  optionsJson: { type: DataTypes.TEXT, allowNull: true },
  keyJson: { type: DataTypes.TEXT, allowNull: false },
  explanation: { type: DataTypes.STRING(800), allowNull: true },
  responseJson: { type: DataTypes.TEXT, allowNull: true },
  outcome: { type: DataTypes.ENUM('correct', 'partial', 'incorrect', 'unknown'), allowNull: true },
  presentedAt: { type: DataTypes.DATE, allowNull: true },
  answeredAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'learner_diagnostic_items', underscored: true });

export const LearnerSkill = sequelize.define('LearnerSkill', {
  id: id(), userId: ref(), diagnosticId: ref(true),
  topic: { type: DataTypes.STRING(120), allowNull: false },
  skill: { type: DataTypes.STRING(80), allowNull: false },
  level: { type: DataTypes.ENUM(...NIVELES), allowNull: false },
  score: { type: DataTypes.INTEGER, allowNull: true },
  source: { type: DataTypes.ENUM('diagnostic', 'manual'), allowNull: false },
}, { tableName: 'learner_skills', underscored: true });

export const LearningRoute = sequelize.define('LearningRoute', {
  id: id(), userId: ref(),
  title: { type: DataTypes.STRING(160), allowNull: false },
  topic: { type: DataTypes.STRING(120), allowNull: false },
  status: { type: DataTypes.ENUM('active', 'archived'), allowNull: false, defaultValue: 'active' },
  weeklyMinutes: { type: DataTypes.INTEGER, allowNull: true },
  generatedBy: { type: DataTypes.ENUM('ai', 'manual'), allowNull: false },
  model: { type: DataTypes.STRING(120), allowNull: true },
  promptVersion: { type: DataTypes.STRING(80), allowNull: true },
}, { tableName: 'learning_routes', underscored: true });

export const LearningRouteStep = sequelize.define('LearningRouteStep', {
  id: id(), routeId: ref(), courseId: ref(true),
  position: { type: DataTypes.INTEGER, allowNull: false },
  kind: { type: DataTypes.ENUM('lesson', 'exercise', 'project', 'assessment', 'course', 'custom'), allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  detail: { type: DataTypes.STRING(800), allowNull: true },
  minutes: { type: DataTypes.INTEGER, allowNull: true },
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  status: { type: DataTypes.ENUM('pending', 'done', 'skipped'), allowNull: false, defaultValue: 'pending' },
  completedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'learning_route_steps', underscored: true });

export const FlashcardDeck = sequelize.define('FlashcardDeck', {
  id: id(), userId: ref(),
  title: { type: DataTypes.STRING(120), allowNull: false },
  topic: { type: DataTypes.STRING(120), allowNull: true },
}, { tableName: 'flashcard_decks', underscored: true });

export const Flashcard = sequelize.define('Flashcard', {
  id: id(), deckId: ref(), userId: ref(),
  front: { type: DataTypes.STRING(400), allowNull: false },
  back: { type: DataTypes.STRING(800), allowNull: false },
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  stability: { type: DataTypes.DECIMAL(9, 3), allowNull: true },
  difficulty: { type: DataTypes.DECIMAL(5, 3), allowNull: true },
  dueAt: { type: DataTypes.DATE, allowNull: true },
  lastReviewedAt: { type: DataTypes.DATE, allowNull: true },
  reps: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lapses: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastGrade: { type: DataTypes.SMALLINT, allowNull: true },
}, { tableName: 'flashcards', underscored: true });

export const PersonalDocument = sequelize.define('PersonalDocument', {
  id: id(), userId: ref(),
  title: { type: DataTypes.STRING(160), allowNull: false },
  source: { type: DataTypes.ENUM('text', 'file'), allowNull: false },
  fileName: { type: DataTypes.STRING(200), allowNull: true },
  chars: { type: DataTypes.INTEGER, allowNull: false },
  textContent: { type: DataTypes.TEXT('long'), allowNull: false },
}, { tableName: 'personal_documents', underscored: true });

// Fase 5b (48): proyectos prácticos del aprendiz con hitos que marca a mano.
export const LearnerProject = sequelize.define('LearnerProject', {
  id: id(), userId: ref(), routeId: ref(true),
  topic: { type: DataTypes.STRING(120), allowNull: false },
  title: { type: DataTypes.STRING(160), allowNull: false },
  level: { type: DataTypes.ENUM(...NIVELES), allowNull: true },
  brief: { type: DataTypes.TEXT, allowNull: false },
  deliverable: { type: DataTypes.STRING(500), allowNull: true },
  milestonesJson: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('active', 'completed', 'archived'), allowNull: false, defaultValue: 'active' },
  aiGenerated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'learner_projects', underscored: true });
