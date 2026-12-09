'use strict';

// Fase 5a: recorrido de bienvenida, perfil y diagnóstico del aprendiz, rutas, tarjetas de estudio
// y base de conocimiento personal. Todo es privado de cada persona.
const TABLAS = [
  'personal_documents', 'flashcards', 'flashcard_decks', 'learning_route_steps', 'learning_routes',
  'learner_skills', 'learner_diagnostic_items', 'learner_diagnostics', 'learner_profiles', 'onboarding_states',
];
const ENUMS = [
  'enum_onboarding_states_status', 'enum_learner_profiles_level', 'enum_learner_diagnostics_status',
  'enum_learner_diagnostic_items_type', 'enum_learner_diagnostic_items_outcome', 'enum_learner_skills_level',
  'enum_learner_skills_source', 'enum_learning_routes_status', 'enum_learning_routes_generated_by',
  'enum_learning_route_steps_kind', 'enum_learning_route_steps_status', 'enum_personal_documents_source',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };
    const nivel = () => ({ type: Sequelize.ENUM('beginner', 'intermediate', 'advanced'), allowNull: true });

    // 23: estado del recorrido por persona, recorrido y versión (sirve en cualquier dispositivo).
    await queryInterface.createTable('onboarding_states', {
      id, user_id: ref('users'),
      tour_key: { type: Sequelize.STRING(40), allowNull: false },
      version: { type: Sequelize.INTEGER, allowNull: false },
      status: { type: Sequelize.ENUM('in_progress', 'paused', 'completed', 'skipped'), allowNull: false },
      step: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      finished_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('onboarding_states', ['user_id', 'tour_key'], { unique: true, name: 'onboarding_states_uno' });

    // 24: perfil voluntario del aprendiz (los intereses siguen en users.learning_interests).
    await queryInterface.createTable('learner_profiles', {
      user_id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      goals: { type: Sequelize.STRING(500), allowNull: true },
      level: nivel(),
      language: { type: Sequelize.STRING(10), allowNull: true },
      weekly_minutes: { type: Sequelize.INTEGER, allowNull: true },
      ...fechas,
    });

    // 24: diagnóstico adaptativo por tema; las claves quedan en el servidor.
    await queryInterface.createTable('learner_diagnostics', {
      id, user_id: ref('users'),
      topic: { type: Sequelize.STRING(120), allowNull: false },
      status: { type: Sequelize.ENUM('in_progress', 'paused', 'postponed', 'completed', 'abandoned'), allowNull: false, defaultValue: 'in_progress' },
      start_difficulty: { type: Sequelize.SMALLINT, allowNull: false },
      current_difficulty: { type: Sequelize.SMALLINT, allowNull: false },
      max_questions: { type: Sequelize.SMALLINT, allowNull: false },
      answered: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      summary_json: { type: Sequelize.TEXT, allowNull: true },
      model: { type: Sequelize.STRING(120), allowNull: true },
      prompt_version: { type: Sequelize.STRING(80), allowNull: true },
      completed_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('learner_diagnostics', ['user_id', 'status'], { name: 'learner_diagnostics_persona' });

    await queryInterface.createTable('learner_diagnostic_items', {
      id, diagnostic_id: ref('learner_diagnostics'),
      position: { type: Sequelize.INTEGER, allowNull: true },
      type: { type: Sequelize.ENUM('single', 'multiple', 'true_false', 'open'), allowNull: false },
      difficulty: { type: Sequelize.SMALLINT, allowNull: false },
      skill: { type: Sequelize.STRING(80), allowNull: false },
      stem: { type: Sequelize.STRING(600), allowNull: false },
      options_json: { type: Sequelize.TEXT, allowNull: true },
      key_json: { type: Sequelize.TEXT, allowNull: false },
      explanation: { type: Sequelize.STRING(800), allowNull: true },
      response_json: { type: Sequelize.TEXT, allowNull: true },
      outcome: { type: Sequelize.ENUM('correct', 'partial', 'incorrect', 'unknown'), allowNull: true },
      presented_at: { type: Sequelize.DATE, allowNull: true },
      answered_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('learner_diagnostic_items', ['diagnostic_id', 'position'], { name: 'learner_diagnostic_items_orden' });

    // 24: habilidades por tema, del diagnóstico o declaradas a mano (nunca una nota).
    await queryInterface.createTable('learner_skills', {
      id, user_id: ref('users'), diagnostic_id: ref('learner_diagnostics', true, 'SET NULL'),
      topic: { type: Sequelize.STRING(120), allowNull: false },
      skill: { type: Sequelize.STRING(80), allowNull: false },
      level: { ...nivel(), allowNull: false },
      score: { type: Sequelize.INTEGER, allowNull: true },
      source: { type: Sequelize.ENUM('diagnostic', 'manual'), allowNull: false },
      ...fechas,
    });
    await queryInterface.addIndex('learner_skills', ['user_id', 'topic', 'skill'], { unique: true, name: 'learner_skills_uno' });

    // 25: ruta editable; los pasos de curso apuntan a cursos reales del catálogo.
    await queryInterface.createTable('learning_routes', {
      id, user_id: ref('users'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      topic: { type: Sequelize.STRING(120), allowNull: false },
      status: { type: Sequelize.ENUM('active', 'archived'), allowNull: false, defaultValue: 'active' },
      weekly_minutes: { type: Sequelize.INTEGER, allowNull: true },
      generated_by: { type: Sequelize.ENUM('ai', 'manual'), allowNull: false },
      model: { type: Sequelize.STRING(120), allowNull: true },
      prompt_version: { type: Sequelize.STRING(80), allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('learning_routes', ['user_id', 'status'], { name: 'learning_routes_persona' });

    await queryInterface.createTable('learning_route_steps', {
      id, route_id: ref('learning_routes'), course_id: ref('courses', true, 'SET NULL'),
      position: { type: Sequelize.INTEGER, allowNull: false },
      kind: { type: Sequelize.ENUM('lesson', 'exercise', 'project', 'assessment', 'course', 'custom'), allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      detail: { type: Sequelize.STRING(800), allowNull: true },
      minutes: { type: Sequelize.INTEGER, allowNull: true },
      ai_generated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      status: { type: Sequelize.ENUM('pending', 'done', 'skipped'), allowNull: false, defaultValue: 'pending' },
      completed_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('learning_route_steps', ['route_id', 'position'], { name: 'learning_route_steps_orden' });

    // 46: mazos y tarjetas con su estado de repaso espaciado (FSRS).
    await queryInterface.createTable('flashcard_decks', {
      id, user_id: ref('users'),
      title: { type: Sequelize.STRING(120), allowNull: false },
      topic: { type: Sequelize.STRING(120), allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('flashcard_decks', ['user_id'], { name: 'flashcard_decks_persona' });

    await queryInterface.createTable('flashcards', {
      id, deck_id: ref('flashcard_decks'), user_id: ref('users'),
      front: { type: Sequelize.STRING(400), allowNull: false },
      back: { type: Sequelize.STRING(800), allowNull: false },
      ai_generated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      stability: { type: Sequelize.DECIMAL(9, 3), allowNull: true },
      difficulty: { type: Sequelize.DECIMAL(5, 3), allowNull: true },
      due_at: { type: Sequelize.DATE, allowNull: true },
      last_reviewed_at: { type: Sequelize.DATE, allowNull: true },
      reps: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      lapses: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      last_grade: { type: Sequelize.SMALLINT, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('flashcards', ['user_id', 'due_at'], { name: 'flashcards_repaso' });
    await queryInterface.addIndex('flashcards', ['deck_id'], { name: 'flashcards_mazo' });

    // 47: documentos privados para consultar con IA; solo se guarda el texto, nunca el archivo.
    await queryInterface.createTable('personal_documents', {
      id, user_id: ref('users'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      source: { type: Sequelize.ENUM('text', 'file'), allowNull: false },
      file_name: { type: Sequelize.STRING(200), allowNull: true },
      chars: { type: Sequelize.INTEGER, allowNull: false },
      text_content: { type: Sequelize.TEXT('long'), allowNull: false },
      ...fechas,
    });
    await queryInterface.addIndex('personal_documents', ['user_id'], { name: 'personal_documents_persona' });

    // La base personal nace apagada: la plataforma la enciende desde «Flags».
    const ahora = new Date();
    const [existe] = await queryInterface.sequelize.query("SELECT id FROM feature_flags WHERE flag_key = 'personal_rag' AND institution_id IS NULL");
    if (!existe.length) {
      await queryInterface.bulkInsert('feature_flags', [{
        flag_key: 'personal_rag', enabled: false, institution_id: null, updated_by: null, created_at: ahora, updated_at: ahora,
        description: 'Base de conocimiento personal (RAG privado) para estudiantes y aprendices. Usa IA con cuota propia.',
      }]);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('feature_flags', { flag_key: 'personal_rag' });
    for (const tabla of TABLAS) await queryInterface.dropTable(tabla);
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ENUMS) await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
    }
  },
};
