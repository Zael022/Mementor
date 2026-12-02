'use strict';

// Parte H: control de salida de pestaña en evaluaciones (apagado por defecto).
// La nota de las respuestas (score_pct) no cambia: la penalización se guarda aparte y la nota final se deriva.
const ESCALA_MEDIA = JSON.stringify([{ type: 'warning' }, { type: 'penalty', pct: 5 }, { type: 'penalty', pct: 10 }, { type: 'finish' }]);

module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.addColumn('assessments', 'exit_mode', { type: Sequelize.ENUM('off', 'log', 'penalize', 'penalize_finish'), allowNull: false, defaultValue: 'off' });
    await queryInterface.addColumn('assessments', 'exit_tolerance_seconds', { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 3 });
    await queryInterface.addColumn('assessments', 'exit_scale', { type: Sequelize.JSON, allowNull: true });
    await queryInterface.addColumn('assessments', 'exit_fullscreen', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await queryInterface.addColumn('assessments', 'exit_penalty_cap_pct', { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 50 });
    await queryInterface.sequelize.query('UPDATE assessments SET exit_scale = :escala', { replacements: { escala: ESCALA_MEDIA } });

    await queryInterface.addColumn('assessment_attempts', 'penalty_pct', { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 0 });
    await queryInterface.addColumn('assessment_attempts', 'final_score_pct', { type: Sequelize.DECIMAL(5, 2), allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'finished_by_exits', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await queryInterface.addColumn('assessment_attempts', 'rules_accepted_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'last_beat_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'reopened_until', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'draft_answers', { type: Sequelize.JSON, allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'exit_justification', { type: Sequelize.STRING(1000), allowNull: true });
    await queryInterface.addColumn('assessment_attempts', 'exits_confirmed_at', { type: Sequelize.DATE, allowNull: true });
    // Los intentos ya entregados conservan su nota como nota final.
    await queryInterface.sequelize.query('UPDATE assessment_attempts SET final_score_pct = score_pct WHERE score_pct IS NOT NULL');

    await queryInterface.createTable('attempt_exits', {
      id, attempt_id: ref('assessment_attempts'),
      client_event_id: { type: Sequelize.STRING(40), allowNull: false },
      kind: { type: Sequelize.ENUM('hidden', 'blur', 'fullscreen', 'gap', 'offline'), allowNull: false },
      started_at: { type: Sequelize.DATE, allowNull: false },
      duration_seconds: { type: Sequelize.INTEGER, allowNull: false },
      counted: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      not_counted_reason: { type: Sequelize.ENUM('tolerance', 'exempt', 'offline'), allowNull: true },
      consequence: { type: Sequelize.ENUM('none', 'warning', 'penalty', 'finish'), allowNull: false, defaultValue: 'none' },
      penalty_pct: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      voided_at: { type: Sequelize.DATE, allowNull: true },
      voided_by: ref('users', true, 'SET NULL'),
      void_reason: { type: Sequelize.STRING(500), allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('attempt_exits', ['attempt_id', 'client_event_id'], { unique: true, name: 'attempt_exits_una_por_evento' });

    await queryInterface.createTable('assessment_exit_exemptions', {
      id, assessment_id: ref('assessments'), student_id: ref('users'),
      kind: { type: Sequelize.ENUM('exempt', 'extra_tolerance'), allowNull: false },
      tolerance_seconds: { type: Sequelize.SMALLINT, allowNull: true },
      note: { type: Sequelize.STRING(300), allowNull: true },
      created_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('assessment_exit_exemptions', ['assessment_id', 'student_id'], { unique: true, name: 'exit_exemptions_una' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('assessment_exit_exemptions');
    await queryInterface.dropTable('attempt_exits');
    for (const columna of ['penalty_pct', 'final_score_pct', 'finished_by_exits', 'rules_accepted_at', 'last_beat_at', 'reopened_until', 'draft_answers', 'exit_justification', 'exits_confirmed_at']) {
      await queryInterface.removeColumn('assessment_attempts', columna);
    }
    for (const columna of ['exit_mode', 'exit_tolerance_seconds', 'exit_scale', 'exit_fullscreen', 'exit_penalty_cap_pct']) {
      await queryInterface.removeColumn('assessments', columna);
    }
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_assessments_exit_mode', 'enum_attempt_exits_kind', 'enum_attempt_exits_not_counted_reason', 'enum_attempt_exits_consequence', 'enum_assessment_exit_exemptions_kind']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
