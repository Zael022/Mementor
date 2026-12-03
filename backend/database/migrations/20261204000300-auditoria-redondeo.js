'use strict';

// La nota se calcula al consultar: el evento registra qué cursos reciben la nueva regla.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`INSERT INTO audit_logs (institution_id, actor_id, action, resource_type, resource_id, metadata_json)
      SELECT c.institution_id, NULL, 'grade.rounding_activated', 'course', c.id,
             JSON_OBJECT('scale', i.grade_scale, 'rounding', i.grade_rounding, 'passingPct', i.grade_passing_pct)
        FROM courses c JOIN institutions i ON i.id = c.institution_id
        LEFT JOIN course_grade_closures cl ON cl.course_id = c.id
       WHERE c.status <> 'archived' AND cl.course_id IS NULL`);
  },
  async down(queryInterface) {
    await queryInterface.sequelize.query(`INSERT INTO audit_logs (institution_id, actor_id, action, resource_type, resource_id)
      SELECT c.institution_id, NULL, 'grade.rounding_rollback', 'course', c.id
        FROM courses c LEFT JOIN course_grade_closures cl ON cl.course_id = c.id
       WHERE c.status <> 'archived' AND cl.course_id IS NULL`);
  },
};
