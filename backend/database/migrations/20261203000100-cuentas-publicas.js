'use strict';

// Parte J1: cuentas públicas (aprendiz sin institución), confirmación del correo y consentimiento
// de la persona responsable para menores de 13 a 17 años. Las cuentas por invitación no cambian.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: tabla, key: 'id' }, onDelete: 'CASCADE' });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.bulkInsert('roles', [{
      code: 'learner', name: 'Aprendiz público', description: 'Persona registrada por su cuenta: solo accede a los cursos públicos donde se matricula.',
      created_at: new Date(), updated_at: new Date(),
    }]);
    await queryInterface.addColumn('users', 'birth_date', { type: Sequelize.DATEONLY, allowNull: true });
    await queryInterface.addColumn('users', 'email_verified_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('users', 'guardian_status', { type: Sequelize.ENUM('not_required', 'pending', 'approved'), allowNull: true });
    await queryInterface.addColumn('users', 'public_signup', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });

    await queryInterface.createTable('email_verifications', {
      id, user_id: ref('users'),
      token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.createTable('guardian_consents', {
      id, user_id: ref('users'),
      guardian_email: { type: Sequelize.STRING(190), allowNull: false },
      token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      approved_at: { type: Sequelize.DATE, allowNull: true },
      policy_version: { type: Sequelize.STRING(20), allowNull: false },
      ...fechas,
    });
  },

  async down(queryInterface) {
    // Las cuentas personales con actividad no se pueden borrar sin perder datos: se avisa antes de tocar nada.
    const [[{ total }]] = await queryInterface.sequelize.query("SELECT COUNT(*) AS total FROM users WHERE role = 'learner'");
    if (Number(total) > 0) throw new Error(`Hay ${total} cuenta(s) personal(es). Bórralas o expórtalas antes de revertir esta migración.`);
    await queryInterface.dropTable('guardian_consents');
    await queryInterface.dropTable('email_verifications');
    for (const columna of ['public_signup', 'guardian_status', 'email_verified_at', 'birth_date']) await queryInterface.removeColumn('users', columna);
    if (queryInterface.sequelize.getDialect() === 'postgres') await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_users_guardian_status"');
    await queryInterface.bulkDelete('roles', { code: 'learner' });
  },
};
