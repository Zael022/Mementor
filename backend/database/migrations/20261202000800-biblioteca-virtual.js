'use strict';

// Parte G: biblioteca virtual de cada institución. Solo libros con licencia que permita distribuirlos.
// Nada de libros de ejemplo: el catálogo empieza vacío.
const LICENCIAS = ['public_domain', 'cc0', 'cc_by', 'cc_by_sa', 'cc_by_nc', 'cc_by_nc_sa', 'cc_by_nd', 'cc_by_nc_nd', 'open_textbook', 'institutional_own', 'institutional_license'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.createTable('library_books', {
      id, institution_id: ref('institutions'),
      title: { type: Sequelize.STRING(200), allowNull: false },
      authors: { type: Sequelize.STRING(300), allowNull: false },
      subject: { type: Sequelize.STRING(80), allowNull: true },
      level: { type: Sequelize.STRING(80), allowNull: true },
      language: { type: Sequelize.STRING(40), allowNull: false, defaultValue: 'Español' },
      year: { type: Sequelize.SMALLINT, allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      format: { type: Sequelize.ENUM('pdf', 'epub'), allowNull: false },
      file_stored_name: { type: Sequelize.STRING(64), allowNull: false },
      file_name: { type: Sequelize.STRING(255), allowNull: false },
      size_bytes: { type: Sequelize.BIGINT, allowNull: false },
      cover_stored_name: { type: Sequelize.STRING(64), allowNull: true },
      license: { type: Sequelize.ENUM(...LICENCIAS), allowNull: false },
      license_notes: { type: Sequelize.STRING(500), allowNull: true },
      source: { type: Sequelize.STRING(500), allowNull: true },
      allow_download: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      status: { type: Sequelize.ENUM('pending', 'published', 'rejected', 'archived'), allowNull: false, defaultValue: 'pending' },
      submitted_by: ref('users', true, 'SET NULL'),
      reviewed_by: ref('users', true, 'SET NULL'),
      reviewed_at: { type: Sequelize.DATE, allowNull: true },
      review_note: { type: Sequelize.STRING(500), allowNull: true },
      // Uso agregado: cuántas veces se abrió y se descargó (nunca quién).
      read_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      download_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      ...fechas,
    });
    await queryInterface.addIndex('library_books', ['institution_id', 'status'], { name: 'library_books_catalogo' });

    await queryInterface.createTable('library_course_readings', {
      id, book_id: ref('library_books'), course_id: ref('courses'), assigned_by: ref('users', true, 'SET NULL'), ...fechas,
    });
    await queryInterface.addIndex('library_course_readings', ['course_id', 'book_id'], { unique: true, name: 'library_readings_una' });

    // Última posición de lectura de cada persona: solo la ve esa persona (para continuar donde iba).
    await queryInterface.createTable('library_reading_progress', {
      id, user_id: ref('users'), book_id: ref('library_books'),
      position: { type: Sequelize.STRING(300), allowNull: false },
      percent: { type: Sequelize.DECIMAL(5, 2), allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('library_reading_progress', ['user_id', 'book_id'], { unique: true, name: 'library_progress_uno' });

    // Tiempo de lectura activa por día (Parte G + B). No guarda qué libro: solo si fue una lectura del curso.
    await queryInterface.createTable('library_reading_daily', {
      id, student_id: ref('users'), course_id: ref('courses', true),
      scope_key: { type: Sequelize.STRING(30), allowNull: false },
      day: { type: Sequelize.DATEONLY, allowNull: false },
      reading_seconds: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      last_beat_id: { type: Sequelize.STRING(40), allowNull: true },
      last_beat_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('library_reading_daily', ['student_id', 'scope_key', 'day'], { unique: true, name: 'library_reading_daily_uno' });
  },

  async down(queryInterface) {
    for (const tabla of ['library_reading_daily', 'library_reading_progress', 'library_course_readings', 'library_books']) await queryInterface.dropTable(tabla);
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_library_books_format', 'enum_library_books_license', 'enum_library_books_status']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
