'use strict';

// Fase 3 (componentes 09–11): permisos por material, política de comentarios y comentarios moderables.
// El dueño es quien subió el material (y la dirección); aquí solo se guardan las excepciones explícitas.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.addColumn('materials', 'comment_policy', {
      type: Sequelize.ENUM('course', 'restricted', 'closed'), allowNull: false, defaultValue: 'course',
    });
    await queryInterface.createTable('material_permissions', {
      id, material_id: ref('materials'), user_id: ref('users'),
      role: { type: Sequelize.ENUM('editor', 'commenter', 'viewer'), allowNull: false },
      granted_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('material_permissions', ['material_id', 'user_id'], { unique: true, name: 'material_permissions_una' });
    await queryInterface.addIndex('material_permissions', ['user_id'], { name: 'material_permissions_persona' });
    await queryInterface.createTable('material_comments', {
      id, material_id: ref('materials'), course_id: ref('courses'), author_id: ref('users'),
      parent_id: ref('material_comments', true),
      body: { type: Sequelize.TEXT, allowNull: false },
      hidden_at: { type: Sequelize.DATE, allowNull: true },
      hidden_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('material_comments', ['material_id', 'id'], { name: 'material_comments_material' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('material_comments');
    await queryInterface.dropTable('material_permissions');
    await queryInterface.removeColumn('materials', 'comment_policy');
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_material_permissions_role', 'enum_materials_comment_policy']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
