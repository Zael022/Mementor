'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('institutions', 'grade_scale', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 10 });
    await queryInterface.addColumn('institutions', 'grade_rounding', { type: Sequelize.STRING(12), allowNull: false, defaultValue: 'unit' });
    await queryInterface.addColumn('institutions', 'grade_passing_pct', { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 70 });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('institutions', 'grade_passing_pct');
    await queryInterface.removeColumn('institutions', 'grade_rounding');
    await queryInterface.removeColumn('institutions', 'grade_scale');
  },
};
