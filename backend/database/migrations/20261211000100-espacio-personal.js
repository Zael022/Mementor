'use strict';

// Fase 4b: sesiones de enfoque (Pomodoro), metas y apuntes personales. Todo es privado de cada persona.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    // 49: cada bloque de enfoque; el servidor recorta los segundos al tiempo real transcurrido.
    await queryInterface.createTable('focus_sessions', {
      id, user_id: ref('users'), course_id: ref('courses', true, 'SET NULL'),
      label: { type: Sequelize.STRING(120), allowNull: true },
      planned_minutes: { type: Sequelize.INTEGER, allowNull: false },
      focus_seconds: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      completed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      started_at: { type: Sequelize.DATE, allowNull: false },
      ended_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('focus_sessions', ['user_id', 'started_at'], { name: 'focus_sessions_persona' });

    // 50: metas con avance calculado (minutos de enfoque o lecciones) o manual.
    await queryInterface.createTable('learner_goals', {
      id, user_id: ref('users'), course_id: ref('courses', true, 'SET NULL'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      metric: { type: Sequelize.ENUM('focus_minutes', 'lessons', 'custom'), allowNull: false },
      period: { type: Sequelize.ENUM('week', 'month', 'total'), allowNull: false, defaultValue: 'week' },
      target: { type: Sequelize.INTEGER, allowNull: false },
      manual_progress: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      due_on: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.ENUM('active', 'achieved', 'archived'), allowNull: false, defaultValue: 'active' },
      achieved_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('learner_goals', ['user_id', 'status'], { name: 'learner_goals_persona' });

    // 45: apuntes personales, opcionalmente ligados a un curso propio.
    await queryInterface.createTable('personal_notes', {
      id, user_id: ref('users'), course_id: ref('courses', true, 'SET NULL'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: false },
      pinned: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...fechas,
    });
    await queryInterface.addIndex('personal_notes', ['user_id', 'updated_at'], { name: 'personal_notes_persona' });
  },

  async down(queryInterface) {
    for (const tabla of ['personal_notes', 'learner_goals', 'focus_sessions']) await queryInterface.dropTable(tabla);
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_learner_goals_metric', 'enum_learner_goals_period', 'enum_learner_goals_status']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
