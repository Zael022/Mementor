'use strict';

// Parte J2: cursos públicos separados de los internos, ficha del catálogo y matrículas desde el catálogo.
module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (tabla, onDelete = 'CASCADE', allowNull = false) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull, references: { model: tabla, key: 'id' }, onDelete });
    await queryInterface.addColumn('courses', 'audience', { type: Sequelize.ENUM('internal', 'public'), allowNull: false, defaultValue: 'internal' });
    await queryInterface.addColumn('enrollments', 'source', { type: Sequelize.ENUM('institution', 'catalog'), allowNull: false, defaultValue: 'institution' });

    await queryInterface.createTable('catalog_listings', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      course_id: { ...fk('courses'), unique: true },
      institution_id: fk('institutions'),
      status: { type: Sequelize.ENUM('draft', 'pending', 'published', 'rejected', 'hidden'), allowNull: false, defaultValue: 'draft' },
      summary: { type: Sequelize.STRING(300), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: false },
      objectives: { type: Sequelize.TEXT, allowNull: false },
      target_audience: { type: Sequelize.STRING(300), allowNull: false },
      requirements: { type: Sequelize.TEXT, allowNull: true },
      modality: { type: Sequelize.ENUM('virtual', 'in_person', 'hybrid'), allowNull: false, defaultValue: 'virtual' },
      campus_id: fk('campuses', 'SET NULL', true),
      language: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'es' },
      level: { type: Sequelize.ENUM('beginner', 'intermediate', 'advanced'), allowNull: false, defaultValue: 'beginner' },
      self_paced: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      start_date: { type: Sequelize.DATEONLY, allowNull: true },
      end_date: { type: Sequelize.DATEONLY, allowNull: true },
      duration_hours: { type: Sequelize.INTEGER, allowNull: true },
      capacity: { type: Sequelize.INTEGER, allowNull: true },
      price_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      currency: { type: Sequelize.ENUM('CRC', 'USD'), allowNull: false, defaultValue: 'CRC' },
      refund_policy: { type: Sequelize.TEXT, allowNull: true },
      submitted_by: fk('users', 'SET NULL', true),
      submitted_at: { type: Sequelize.DATE, allowNull: true },
      reviewed_by: fk('users', 'SET NULL', true),
      reviewed_at: { type: Sequelize.DATE, allowNull: true },
      review_note: { type: Sequelize.STRING(500), allowNull: true },
      hidden_by: fk('users', 'SET NULL', true),
      hidden_at: { type: Sequelize.DATE, allowNull: true },
      hidden_reason: { type: Sequelize.STRING(500), allowNull: true },
      published_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('catalog_listings', ['status', 'published_at'], { name: 'ix_catalog_status_published' });
    await queryInterface.addIndex('catalog_listings', ['institution_id', 'status'], { name: 'ix_catalog_institution_status' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('catalog_listings');
    await queryInterface.removeColumn('enrollments', 'source');
    await queryInterface.removeColumn('courses', 'audience');
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_catalog_listings_status', 'enum_catalog_listings_modality', 'enum_catalog_listings_level', 'enum_catalog_listings_currency', 'enum_enrollments_source', 'enum_courses_audience']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
