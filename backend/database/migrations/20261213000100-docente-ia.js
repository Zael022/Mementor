'use strict';

// Fase 5b: examen borrador con IA (39), planificador de clases (40), guías y ejercicios como versiones
// de la lección (41), rúbricas (42) y proyectos del aprendiz (48). Todo lo que propone la IA queda en borrador.
const TIPOS_ANTES = ['summary', 'outline', 'examples', 'glossary', 'simpler'];
const TIPOS_NUEVOS = ['study_guide', 'exercises'];
const ENUMS = ['enum_lesson_plans_status', 'enum_rubrics_status', 'enum_learner_projects_level', 'enum_learner_projects_status'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };
    const dialecto = queryInterface.sequelize.getDialect();

    // 39: un examen generado se marca y no se publica sin que el docente confirme que lo revisó.
    await queryInterface.addColumn('assessments', 'ai_generated', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
    await queryInterface.addColumn('assessments', 'ai_reviewed_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('assessments', 'ai_reviewed_by', ref('users', true, 'SET NULL'));
    await queryInterface.addColumn('questions', 'citations_json', { type: Sequelize.TEXT, allowNull: true });

    // 41: guía de estudio y ejercicios se suman a las versiones de la lección (mismo flujo borrador → aprobado).
    if (dialecto === 'postgres') {
      for (const tipo of TIPOS_NUEVOS) await queryInterface.sequelize.query(`ALTER TYPE "enum_lesson_adaptations_kind" ADD VALUE IF NOT EXISTS '${tipo}'`);
    } else {
      await queryInterface.changeColumn('lesson_adaptations', 'kind', { type: Sequelize.ENUM(...TIPOS_ANTES, ...TIPOS_NUEVOS), allowNull: false });
    }

    // 40: plan de clase del docente; puede convertirse en una lección en borrador.
    await queryInterface.createTable('lesson_plans', {
      id, course_id: ref('courses'), topic_id: ref('topics', true, 'SET NULL'), author_id: ref('users'),
      title: { type: Sequelize.STRING(180), allowNull: false },
      minutes: { type: Sequelize.SMALLINT, allowNull: false },
      plan_json: { type: Sequelize.TEXT, allowNull: false },
      status: { type: Sequelize.ENUM('draft', 'ready'), allowNull: false, defaultValue: 'draft' },
      ai_generated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      lesson_id: ref('lessons', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('lesson_plans', ['course_id', 'updated_at'], { name: 'lesson_plans_curso' });

    // 42: una rúbrica por tarea; los estudiantes solo la ven aprobada y con la tarea publicada.
    await queryInterface.createTable('rubrics', {
      id, assignment_id: ref('assignments'),
      criteria_json: { type: Sequelize.TEXT, allowNull: false },
      status: { type: Sequelize.ENUM('draft', 'approved'), allowNull: false, defaultValue: 'draft' },
      ai_generated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_by: ref('users', true, 'SET NULL'), approved_by: ref('users', true, 'SET NULL'),
      approved_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('rubrics', ['assignment_id'], { unique: true, name: 'rubrics_tarea_unica' });

    // 48: proyectos prácticos del aprendiz con hitos marcables; privados de cada persona.
    await queryInterface.createTable('learner_projects', {
      id, user_id: ref('users'), route_id: ref('learning_routes', true, 'SET NULL'),
      topic: { type: Sequelize.STRING(120), allowNull: false },
      title: { type: Sequelize.STRING(160), allowNull: false },
      level: { type: Sequelize.ENUM('beginner', 'intermediate', 'advanced'), allowNull: true },
      brief: { type: Sequelize.TEXT, allowNull: false },
      deliverable: { type: Sequelize.STRING(500), allowNull: true },
      milestones_json: { type: Sequelize.TEXT, allowNull: false },
      status: { type: Sequelize.ENUM('active', 'completed', 'archived'), allowNull: false, defaultValue: 'active' },
      ai_generated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...fechas,
    });
    await queryInterface.addIndex('learner_projects', ['user_id', 'status'], { name: 'learner_projects_persona' });
  },

  async down(queryInterface, Sequelize) {
    const dialecto = queryInterface.sequelize.getDialect();
    for (const tabla of ['learner_projects', 'rubrics', 'lesson_plans']) await queryInterface.dropTable(tabla);
    // Las versiones de los tipos nuevos se borran para poder volver al ENUM anterior.
    await queryInterface.bulkDelete('lesson_adaptations', { kind: TIPOS_NUEVOS });
    if (dialecto === 'postgres') {
      const q = (sql) => queryInterface.sequelize.query(sql);
      await q('ALTER TABLE "lesson_adaptations" ALTER COLUMN "kind" TYPE VARCHAR(20)');
      await q('DROP TYPE "enum_lesson_adaptations_kind"');
      await q(`CREATE TYPE "enum_lesson_adaptations_kind" AS ENUM (${TIPOS_ANTES.map((tipo) => `'${tipo}'`).join(', ')})`);
      await q('ALTER TABLE "lesson_adaptations" ALTER COLUMN "kind" TYPE "enum_lesson_adaptations_kind" USING "kind"::"enum_lesson_adaptations_kind"');
      for (const tipo of ENUMS) await q(`DROP TYPE IF EXISTS "${tipo}"`);
    } else {
      await queryInterface.changeColumn('lesson_adaptations', 'kind', { type: Sequelize.ENUM(...TIPOS_ANTES), allowNull: false });
    }
    await queryInterface.removeColumn('questions', 'citations_json');
    await queryInterface.removeColumn('assessments', 'ai_reviewed_by');
    await queryInterface.removeColumn('assessments', 'ai_reviewed_at');
    await queryInterface.removeColumn('assessments', 'ai_generated');
  },
};
