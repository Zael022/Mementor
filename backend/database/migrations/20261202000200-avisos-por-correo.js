'use strict';

// Parte F: avisos por correo de lo que cambia el docente. Cola de salida, enlaces de baja de un solo uso
// y la frecuencia por categoría en las preferencias (inmediato, resumen diario o nunca).
const FRECUENCIA = ['immediate', 'daily', 'never'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const preferencias = [
      ['notify_publications', 'daily'],
      ['notify_dates', 'immediate'],
      ['notify_grades', 'immediate'],
      ['notify_classes', 'immediate'],
    ];
    for (const [columna, porDefecto] of preferencias) {
      await queryInterface.addColumn('user_preferences', columna, { type: Sequelize.ENUM(...FRECUENCIA), allowNull: false, defaultValue: porDefecto });
    }

    await queryInterface.createTable('notification_outbox', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      institution_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'institutions', key: 'id' }, onDelete: 'CASCADE' },
      course_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'courses', key: 'id' }, onDelete: 'CASCADE' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      category: { type: Sequelize.ENUM('publications', 'dates', 'grades', 'classes'), allowNull: false },
      event: { type: Sequelize.STRING(40), allowNull: false },
      item_type: { type: Sequelize.STRING(30), allowNull: false },
      item_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      link_path: { type: Sequelize.STRING(300), allowNull: false },
      dedupe_key: { type: Sequelize.STRING(191), allowNull: false, unique: true },
      status: { type: Sequelize.ENUM('pending', 'sent', 'failed', 'not_configured', 'skipped'), allowNull: false, defaultValue: 'pending' },
      attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      available_at: { type: Sequelize.DATE, allowNull: false },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      last_error: { type: Sequelize.STRING(200), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('notification_outbox', ['status', 'available_at'], { name: 'notification_outbox_pendientes' });
    await queryInterface.addIndex('notification_outbox', ['user_id', 'status'], { name: 'notification_outbox_persona' });

    await queryInterface.createTable('notification_unsubscribe_tokens', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      category: { type: Sequelize.ENUM('publications', 'dates', 'grades', 'classes'), allowNull: false },
      token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('notification_unsubscribe_tokens');
    await queryInterface.dropTable('notification_outbox');
    for (const columna of ['notify_classes', 'notify_grades', 'notify_dates', 'notify_publications']) {
      await queryInterface.removeColumn('user_preferences', columna);
    }
    // MySQL borra el tipo ENUM con la columna; en PostgreSQL hay que borrar los tipos a mano.
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_user_preferences_notify_publications', 'enum_user_preferences_notify_dates', 'enum_user_preferences_notify_grades', 'enum_user_preferences_notify_classes',
        'enum_notification_outbox_category', 'enum_notification_outbox_status', 'enum_notification_unsubscribe_tokens_category']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
