'use strict';

// Parte J2b: salas de foro para el aprendiz público («Sala del catálogo» de cada institución y la de su curso),
// aparte de las salas del alumnado institucional.
module.exports = {
  async up(queryInterface, Sequelize) {
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      await queryInterface.sequelize.query('ALTER TYPE "enum_forum_rooms_audience" ADD VALUE IF NOT EXISTS \'learners\'');
    } else {
      await queryInterface.changeColumn('forum_rooms', 'audience', { type: Sequelize.ENUM('students', 'teachers', 'learners'), allowNull: false });
    }
  },

  async down(queryInterface, Sequelize) {
    // Las salas del catálogo (y sus temas y mensajes, en cascada) se borran antes de quitar el valor.
    await queryInterface.sequelize.query("DELETE FROM forum_rooms WHERE audience = 'learners'");
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      await queryInterface.sequelize.query('ALTER TABLE forum_rooms ALTER COLUMN audience TYPE VARCHAR(20)');
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_forum_rooms_audience"');
      await queryInterface.sequelize.query('CREATE TYPE "enum_forum_rooms_audience" AS ENUM (\'students\', \'teachers\')');
      await queryInterface.sequelize.query('ALTER TABLE forum_rooms ALTER COLUMN audience TYPE "enum_forum_rooms_audience" USING audience::"enum_forum_rooms_audience"');
    } else {
      await queryInterface.changeColumn('forum_rooms', 'audience', { type: Sequelize.ENUM('students', 'teachers'), allowNull: false });
    }
  },
};
