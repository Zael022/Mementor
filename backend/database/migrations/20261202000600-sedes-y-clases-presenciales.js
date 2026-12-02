'use strict';

// Parte E: sedes físicas, edificios y aulas de cada institución, y modalidad de las clases (virtual, presencial o híbrida).
// Una institución sin sedes sigue funcionando solo en modo virtual. Ninguna sede de ejemplo.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };
    const coordenada = (precision) => ({ type: Sequelize.DECIMAL(precision, 6), allowNull: true });
    const foto = { photo_stored_name: { type: Sequelize.STRING(64), allowNull: true }, photo_file_name: { type: Sequelize.STRING(255), allowNull: true } };

    await queryInterface.createTable('campuses', {
      id, institution_id: ref('institutions'),
      name: { type: Sequelize.STRING(120), allowNull: false },
      address: { type: Sequelize.STRING(300), allowNull: false },
      latitude: { ...coordenada(9), allowNull: false },
      longitude: { ...coordenada(10), allowNull: false },
      opening_hours: { type: Sequelize.STRING(300), allowNull: true },
      phone: { type: Sequelize.STRING(40), allowNull: true },
      access_notes: { type: Sequelize.TEXT, allowNull: true },
      directions: { type: Sequelize.TEXT, allowNull: true },
      ...foto, ...fechas,
    });
    await queryInterface.addIndex('campuses', ['institution_id', 'name'], { unique: true, name: 'campuses_nombre_unico' });
    await queryInterface.createTable('campus_buildings', {
      id, campus_id: ref('campuses'),
      name: { type: Sequelize.STRING(120), allowNull: false },
      latitude: coordenada(9), longitude: coordenada(10),
      directions: { type: Sequelize.TEXT, allowNull: true },
      has_ramp: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      has_elevator: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      has_accessible_restroom: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...foto, ...fechas,
    });
    await queryInterface.addIndex('campus_buildings', ['campus_id', 'name'], { unique: true, name: 'campus_buildings_nombre_unico' });
    await queryInterface.createTable('classrooms', {
      id, campus_id: ref('campuses'), building_id: ref('campus_buildings', true),
      name: { type: Sequelize.STRING(120), allowNull: false },
      floor: { type: Sequelize.STRING(30), allowNull: true },
      capacity: { type: Sequelize.INTEGER, allowNull: true },
      directions: { type: Sequelize.TEXT, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('classrooms', ['campus_id', 'building_id', 'name'], { unique: true, name: 'classrooms_nombre_unico' });

    await queryInterface.addColumn('class_sessions', 'modality', { type: Sequelize.ENUM('virtual', 'in_person', 'hybrid'), allowNull: false, defaultValue: 'virtual' });
    await queryInterface.addColumn('class_sessions', 'classroom_id', { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'classrooms', key: 'id' }, onDelete: 'SET NULL' });
    // Una clase presencial no necesita enlace.
    await queryInterface.changeColumn('class_sessions', 'meeting_url', { type: Sequelize.STRING(500), allowNull: true });
  },

  async down(queryInterface, Sequelize) {
    // Las clases presenciales no tienen enlace: se les deja uno vacío para poder volver a exigirlo.
    await queryInterface.sequelize.query("UPDATE class_sessions SET meeting_url = '' WHERE meeting_url IS NULL");
    await queryInterface.changeColumn('class_sessions', 'meeting_url', { type: Sequelize.STRING(500), allowNull: false });
    await queryInterface.removeColumn('class_sessions', 'classroom_id');
    await queryInterface.removeColumn('class_sessions', 'modality');
    for (const tabla of ['classrooms', 'campus_buildings', 'campuses']) await queryInterface.dropTable(tabla);
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_class_sessions_modality"');
    }
  },
};
