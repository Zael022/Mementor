'use strict';

// Cuentas de revisión: un grupo de cuentas (una por rol) de la misma persona revisora.
// Todas guardan el id de la cuenta principal; desde cualquiera se cambia de perfil sin otra contraseña.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'reviewer_group_id', {
      type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL',
    });
    await queryInterface.addIndex('users', ['reviewer_group_id', 'role'], { name: 'ix_users_reviewer_group_role' });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('users', 'ix_users_reviewer_group_role');
    await queryInterface.removeColumn('users', 'reviewer_group_id');
  },
};
