'use strict';

// Parte J4: búsqueda inteligente del catálogo e intereses para las recomendaciones.
// La búsqueda no se guarda asociada a la persona: solo se cuenta su uso de IA (sin el texto)
// y se agregan los términos que no tuvieron resultados.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'learning_interests', { type: Sequelize.TEXT, allowNull: true });

    await queryInterface.createTable('catalog_ai_searches', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      cache_hit: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('catalog_ai_searches', ['user_id', 'created_at'], { name: 'ix_catalog_ai_searches_user' });

    await queryInterface.createTable('catalog_search_cache', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      cache_key: { type: Sequelize.STRING(64), allowNull: false, unique: true },
      result_json: { type: Sequelize.TEXT, allowNull: false },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('catalog_search_cache', ['expires_at'], { name: 'ix_catalog_search_cache_expires' });

    await queryInterface.createTable('catalog_search_misses', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      term: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      last_seen_at: { type: Sequelize.DATE, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('catalog_search_misses');
    await queryInterface.dropTable('catalog_search_cache');
    await queryInterface.dropTable('catalog_ai_searches');
    await queryInterface.removeColumn('users', 'learning_interests');
  },
};
