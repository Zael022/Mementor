'use strict';

// Parte J5a (ADR 0018): diagnóstico inicial de un curso. Sin «estilos de aprendizaje»: conocimientos previos
// (no afectan la nota), preferencias y contexto. El docente lo activa y elige o escribe las preguntas.
module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (tabla, onDelete = 'CASCADE', allowNull = false) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull, references: { model: tabla, key: 'id' }, onDelete });
    const tiempos = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.createTable('course_diagnostics', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      course_id: { ...fk('courses'), unique: true },
      enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      intro: { type: Sequelize.STRING(600), allowNull: true },
      updated_by: fk('users', 'SET NULL', true),
      ...tiempos,
    });

    await queryInterface.createTable('diagnostic_questions', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      course_id: fk('courses'),
      module_id: fk('modules', 'SET NULL', true),
      source_question_id: fk('questions', 'SET NULL', true),
      stem: { type: Sequelize.STRING(1000), allowNull: false },
      position: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      ...tiempos,
    });
    await queryInterface.addIndex('diagnostic_questions', ['course_id', 'position'], { name: 'ix_diagnostic_questions_course' });

    await queryInterface.createTable('diagnostic_options', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      question_id: fk('diagnostic_questions'),
      body: { type: Sequelize.STRING(500), allowNull: false },
      is_correct: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      position: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      ...tiempos,
    });

    await queryInterface.createTable('diagnostic_responses', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      course_id: fk('courses'),
      user_id: fk('users'),
      skipped: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      answers_json: { type: Sequelize.TEXT, allowNull: true },
      module_scores_json: { type: Sequelize.TEXT, allowNull: true },
      hours_per_week: { type: Sequelize.INTEGER, allowNull: true },
      pace: { type: Sequelize.ENUM('relaxed', 'steady', 'intensive'), allowNull: true },
      formats_json: { type: Sequelize.TEXT, allowNull: true },
      goals: { type: Sequelize.STRING(500), allowNull: true },
      accessibility_needs: { type: Sequelize.STRING(500), allowNull: true },
      plan_json: { type: Sequelize.TEXT, allowNull: true },
      completed_at: { type: Sequelize.DATE, allowNull: true },
      ...tiempos,
    });
    await queryInterface.addIndex('diagnostic_responses', ['course_id', 'user_id'], { unique: true, name: 'ux_diagnostic_responses_course_user' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('diagnostic_responses');
    await queryInterface.dropTable('diagnostic_options');
    await queryInterface.dropTable('diagnostic_questions');
    await queryInterface.dropTable('course_diagnostics');
    if (queryInterface.sequelize.getDialect() === 'postgres') await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_diagnostic_responses_pace"');
  },
};
