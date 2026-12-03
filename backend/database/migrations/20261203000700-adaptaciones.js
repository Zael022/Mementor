'use strict';

// Parte J5b (ADR 0018): versiones complementarias de una lección generadas con IA a partir del material
// del docente (nunca lo reemplazan). Solo se ven cuando el docente las aprueba. El uso se cuenta en agregado.
module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (tabla, onDelete = 'CASCADE', allowNull = false) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull, references: { model: tabla, key: 'id' }, onDelete });
    const tiempos = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.createTable('lesson_adaptations', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      lesson_id: fk('lessons'),
      kind: { type: Sequelize.ENUM('summary', 'outline', 'examples', 'glossary', 'simpler'), allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
      citations_json: { type: Sequelize.TEXT, allowNull: false },
      status: { type: Sequelize.ENUM('draft', 'approved', 'hidden'), allowNull: false, defaultValue: 'draft' },
      source_hash: { type: Sequelize.STRING(64), allowNull: false },
      prompt_version: { type: Sequelize.STRING(80), allowNull: false },
      model: { type: Sequelize.STRING(120), allowNull: true },
      generated_by: fk('users', 'SET NULL', true),
      generated_at: { type: Sequelize.DATE, allowNull: false },
      reviewed_by: fk('users', 'SET NULL', true),
      reviewed_at: { type: Sequelize.DATE, allowNull: true },
      views: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...tiempos,
    });
    await queryInterface.addIndex('lesson_adaptations', ['lesson_id', 'kind'], { unique: true, name: 'ux_lesson_adaptations_kind' });
    await queryInterface.addIndex('lesson_adaptations', ['generated_by', 'generated_at'], { name: 'ix_lesson_adaptations_generated' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lesson_adaptations');
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_lesson_adaptations_kind', 'enum_lesson_adaptations_status']) await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
    }
  },
};
