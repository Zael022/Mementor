'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('courses', 'grade_legacy_locked', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await queryInterface.sequelize.query("UPDATE courses SET grade_legacy_locked = 1 WHERE status = 'archived'");
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('courses', 'grade_legacy_locked');
  },
};
