'use strict';

// Parte I: pase de lista oficial (asistencia, tardía o ausencia) y justificaciones con comprobante.
// SessionAttendance (quién abrió el enlace) sigue siendo solo una sugerencia para pasar lista.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('institutions', 'justification_days', { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 5 });

    await queryInterface.createTable('attendance_records', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      institution_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'institutions', key: 'id' }, onDelete: 'CASCADE' },
      course_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'courses', key: 'id' }, onDelete: 'CASCADE' },
      session_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'class_sessions', key: 'id' }, onDelete: 'SET NULL' },
      // Clase a la que pertenece el registro: «s:<id de la clase>» o «d:<AAAA-MM-DD>» si no había clase programada.
      roll_key: { type: Sequelize.STRING(24), allowNull: false },
      class_date: { type: Sequelize.DATEONLY, allowNull: false },
      student_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      status: { type: Sequelize.ENUM('present', 'late', 'absent'), allowNull: false },
      late_minutes: { type: Sequelize.SMALLINT, allowNull: true },
      note: { type: Sequelize.STRING(300), allowNull: true },
      recorded_by: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' } },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('attendance_records', ['course_id', 'roll_key', 'student_id'], { unique: true, name: 'attendance_records_uno_por_clase' });
    await queryInterface.addIndex('attendance_records', ['course_id', 'student_id', 'class_date'], { name: 'attendance_records_estudiante' });

    await queryInterface.createTable('attendance_justifications', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      record_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'attendance_records', key: 'id' }, onDelete: 'CASCADE' },
      course_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'courses', key: 'id' }, onDelete: 'CASCADE' },
      student_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE' },
      reason: { type: Sequelize.STRING(500), allowNull: false },
      file_name: { type: Sequelize.STRING(200), allowNull: true },
      stored_name: { type: Sequelize.STRING(120), allowNull: true },
      mime_type: { type: Sequelize.STRING(120), allowNull: true },
      size_bytes: { type: Sequelize.INTEGER, allowNull: true },
      status: { type: Sequelize.ENUM('pending', 'accepted', 'rejected'), allowNull: false, defaultValue: 'pending' },
      submitted_at: { type: Sequelize.DATE, allowNull: false },
      reviewed_at: { type: Sequelize.DATE, allowNull: true },
      reviewed_by: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
      rejection_reason: { type: Sequelize.STRING(500), allowNull: true },
      file_purged_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('attendance_justifications', ['course_id', 'status'], { name: 'attendance_justifications_bandeja' });
    await queryInterface.addIndex('attendance_justifications', ['record_id'], { name: 'attendance_justifications_registro' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('attendance_justifications');
    await queryInterface.dropTable('attendance_records');
    await queryInterface.removeColumn('institutions', 'justification_days');
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_attendance_records_status', 'enum_attendance_justifications_status']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
