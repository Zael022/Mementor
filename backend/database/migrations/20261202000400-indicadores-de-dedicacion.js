'use strict';

// Parte B: actividad de aprendizaje agregada por día (no eventos crudos). Solo tiempo activo con la pestaña
// visible e interacción reciente; las prácticas, entregas y preguntas al tutor se derivan de sus propias tablas.
module.exports = {
  async up(queryInterface, Sequelize) {
    const ref = (tabla, nulo = false) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete: 'CASCADE' });
    await queryInterface.createTable('learning_activity_daily', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      institution_id: ref('institutions'),
      course_id: ref('courses'),
      student_id: ref('users'),
      day: { type: Sequelize.DATEONLY, allowNull: false },
      active_seconds: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      // Último latido aceptado: sirve para no contar más tiempo que el real y descartar repetidos.
      last_beat_at: { type: Sequelize.DATE(3), allowNull: true },
      last_beat_id: { type: Sequelize.STRING(40), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('learning_activity_daily', ['course_id', 'student_id', 'day'], { unique: true, name: 'learning_activity_daily_unico' });
    await queryInterface.createTable('lesson_activity_daily', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      course_id: ref('courses'),
      lesson_id: ref('lessons'),
      student_id: ref('users'),
      day: { type: Sequelize.DATEONLY, allowNull: false },
      active_seconds: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('lesson_activity_daily', ['lesson_id', 'student_id', 'day'], { unique: true, name: 'lesson_activity_daily_unico' });
    await queryInterface.addIndex('lesson_activity_daily', ['course_id', 'student_id'], { name: 'lesson_activity_daily_curso' });
    // Aviso único al estudiante sobre qué se mide.
    await queryInterface.addColumn('user_preferences', 'activity_notice_seen_at', { type: Sequelize.DATE, allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('user_preferences', 'activity_notice_seen_at');
    await queryInterface.dropTable('lesson_activity_daily');
    await queryInterface.dropTable('learning_activity_daily');
  },
};
