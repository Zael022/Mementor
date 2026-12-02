'use strict';

// Parte D: fecha de publicación de lo que el docente publica (para la búsqueda y el calendario).
// Los anuncios y materiales se publican al crearlos: su fecha es created_at y no hace falta columna.
// Lo que ya estaba publicado toma su created_at como fecha de publicación.
const CON_ESTADO = ['lessons', 'assignments', 'assessments', 'quick_quizzes'];

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const tabla of CON_ESTADO) {
      await queryInterface.addColumn(tabla, 'published_at', { type: Sequelize.DATE, allowNull: true });
      await queryInterface.sequelize.query(`UPDATE ${tabla} SET published_at = created_at WHERE status <> 'draft'`);
      await queryInterface.addIndex(tabla, ['course_id', 'published_at'], { name: `${tabla}_curso_publicacion` });
    }
    await queryInterface.addColumn('class_sessions', 'recording_published_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.sequelize.query("UPDATE class_sessions SET recording_published_at = updated_at WHERE recording_url IS NOT NULL AND recording_url <> ''");
    await queryInterface.addIndex('class_sessions', ['course_id', 'recording_published_at'], { name: 'class_sessions_curso_grabacion' });
    await queryInterface.addIndex('announcements', ['course_id', 'created_at'], { name: 'announcements_curso_fecha' });
    await queryInterface.addIndex('materials', ['course_id', 'created_at'], { name: 'materials_curso_fecha' });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('materials', 'materials_curso_fecha');
    await queryInterface.removeIndex('announcements', 'announcements_curso_fecha');
    await queryInterface.removeIndex('class_sessions', 'class_sessions_curso_grabacion');
    await queryInterface.removeColumn('class_sessions', 'recording_published_at');
    for (const tabla of [...CON_ESTADO].reverse()) {
      await queryInterface.removeIndex(tabla, `${tabla}_curso_publicacion`);
      await queryInterface.removeColumn(tabla, 'published_at');
    }
  },
};
