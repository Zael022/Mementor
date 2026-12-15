'use strict';

// Clases en vivo: enlace para invitados (solo ven, escuchan y escriben) y chat guardado de la clase,
// con marca «sin atender» para que el docente no pierda ningún mensaje.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    // Enlace de invitados de la clase: vacío = desactivado. Solo lo ve quien gestiona el curso.
    await queryInterface.addColumn('class_sessions', 'guest_link_token', { type: Sequelize.STRING(64), allowNull: true });
    await queryInterface.addIndex('class_sessions', ['guest_link_token'], { unique: true, name: 'class_sessions_enlace_invitados' });

    // Personas invitadas: sin cuenta; el navegador guarda un acceso propio (aquí solo su huella SHA-256).
    await queryInterface.createTable('class_guests', {
      id,
      session_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'class_sessions', key: 'id' }, onDelete: 'CASCADE' },
      display_name: { type: Sequelize.STRING(60), allowNull: false },
      access_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      removed_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('class_guests', ['session_id'], { name: 'class_guests_clase' });

    // Mensajes del chat de la clase. El autor es una cuenta o una persona invitada; el nombre queda copiado.
    await queryInterface.createTable('class_chat_messages', {
      id,
      session_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'class_sessions', key: 'id' }, onDelete: 'CASCADE' },
      author_user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
      guest_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'class_guests', key: 'id' }, onDelete: 'CASCADE' },
      author_name: { type: Sequelize.STRING(80), allowNull: false },
      author_role: { type: Sequelize.STRING(20), allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: false },
      attended_at: { type: Sequelize.DATE, allowNull: true },
      attended_by: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
      ...fechas,
    });
    await queryInterface.addIndex('class_chat_messages', ['session_id', 'id'], { name: 'class_chat_clase_orden' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('class_chat_messages');
    await queryInterface.dropTable('class_guests');
    await queryInterface.removeIndex('class_sessions', 'class_sessions_enlace_invitados');
    await queryInterface.removeColumn('class_sessions', 'guest_link_token');
  },
};
