'use strict';

// Parte C: retroalimentación de clases (anónima ante el docente; el autor va en una tabla aparte y protegida),
// salas separadas de estudiantes y de docentes, moderación y alertas graves con acceso auditado de la dirección.
const CATEGORIAS_GRAVES = ['threat_violence', 'harassment', 'discrimination', 'sexual', 'self_harm', 'personal_data', 'academic_fraud', 'other'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.createTable('class_feedback', {
      id, institution_id: ref('institutions'), course_id: ref('courses'),
      session_id: ref('class_sessions', true), lesson_id: ref('lessons', true),
      // PostgreSQL no tiene TINYINT: allí se usa SMALLINT (MySQL queda igual).
      rating: { type: queryInterface.sequelize.getDialect() === 'postgres' ? Sequelize.SMALLINT : Sequelize.TINYINT, allowNull: true },
      categories: { type: Sequelize.JSON, allowNull: false },
      video_second: { type: Sequelize.INTEGER, allowNull: true },
      part_text: { type: Sequelize.STRING(200), allowNull: true },
      comment: { type: Sequelize.STRING(1000), allowNull: true },
      editable_until: { type: Sequelize.DATE, allowNull: false },
      hidden_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('class_feedback', ['course_id', 'session_id'], { name: 'class_feedback_clase' });
    await queryInterface.addIndex('class_feedback', ['course_id', 'lesson_id'], { name: 'class_feedback_leccion' });
    // Autor protegido: solo lo usan el propio estudiante (para editar) y la apertura auditada de una alerta grave.
    await queryInterface.createTable('class_feedback_authors', {
      id, feedback_id: { ...ref('class_feedback'), unique: true }, student_id: ref('users'), target_key: { type: Sequelize.STRING(24), allowNull: false }, ...fechas,
    });
    await queryInterface.addIndex('class_feedback_authors', ['student_id', 'target_key'], { unique: true, name: 'class_feedback_authors_una_por_clase' });

    await queryInterface.createTable('forum_rooms', {
      id, institution_id: ref('institutions'), course_id: ref('courses', true),
      audience: { type: Sequelize.ENUM('students', 'teachers'), allowNull: false },
      room_key: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      ...fechas,
    });
    await queryInterface.createTable('forum_topics', {
      id, room_id: ref('forum_rooms'), author_id: ref('users'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      last_post_at: { type: Sequelize.DATE, allowNull: false },
      ...fechas,
    });
    await queryInterface.addIndex('forum_topics', ['room_id', 'last_post_at'], { name: 'forum_topics_sala' });
    await queryInterface.createTable('forum_posts', {
      id, topic_id: ref('forum_topics'), room_id: ref('forum_rooms'), author_id: ref('users'),
      body: { type: Sequelize.TEXT, allowNull: false },
      edited_at: { type: Sequelize.DATE, allowNull: true },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
      hidden_at: { type: Sequelize.DATE, allowNull: true },
      hidden_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('forum_posts', ['topic_id', 'id'], { name: 'forum_posts_tema' });
    await queryInterface.createTable('forum_reactions', {
      id, post_id: ref('forum_posts'), user_id: ref('users'), ...fechas,
    });
    await queryInterface.addIndex('forum_reactions', ['post_id', 'user_id'], { unique: true, name: 'forum_reactions_una' });
    await queryInterface.createTable('forum_moderators', {
      id, institution_id: ref('institutions'), user_id: ref('users'),
      audience: { type: Sequelize.ENUM('students', 'teachers'), allowNull: false },
      designated_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('forum_moderators', ['user_id', 'audience'], { unique: true, name: 'forum_moderators_uno' });
    await queryInterface.createTable('forum_sanctions', {
      id, institution_id: ref('institutions'), user_id: ref('users'),
      kind: { type: Sequelize.ENUM('warning', 'suspension'), allowNull: false },
      until: { type: Sequelize.DATE, allowNull: true },
      note: { type: Sequelize.STRING(500), allowNull: true },
      seen_at: { type: Sequelize.DATE, allowNull: true },
      created_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('forum_sanctions', ['user_id', 'kind'], { name: 'forum_sanctions_persona' });

    await queryInterface.createTable('safety_alerts', {
      id, institution_id: ref('institutions'),
      source: { type: Sequelize.ENUM('report', 'automatic', 'moderation'), allowNull: false },
      category: { type: Sequelize.ENUM(...CATEGORIAS_GRAVES), allowNull: false },
      urgent: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      target_type: { type: Sequelize.ENUM('forum_post', 'class_feedback'), allowNull: false },
      target_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },
      place_label: { type: Sequelize.STRING(200), allowNull: false },
      reporter_id: ref('users', true, 'SET NULL'),
      report_reason: { type: Sequelize.STRING(500), allowNull: true },
      status: { type: Sequelize.ENUM('open', 'in_review', 'closed'), allowNull: false, defaultValue: 'open' },
      opened_by: ref('users', true, 'SET NULL'),
      opened_at: { type: Sequelize.DATE, allowNull: true },
      closed_by: ref('users', true, 'SET NULL'),
      closed_at: { type: Sequelize.DATE, allowNull: true },
      closing_note: { type: Sequelize.STRING(500), allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('safety_alerts', ['institution_id', 'status'], { name: 'safety_alerts_bandeja' });
    await queryInterface.addIndex('safety_alerts', ['target_type', 'target_id'], { name: 'safety_alerts_objetivo' });

    await queryInterface.addColumn('user_preferences', 'forum_rules_accepted_at', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addColumn('institutions', 'safety_protocol', { type: Sequelize.TEXT, allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('institutions', 'safety_protocol');
    await queryInterface.removeColumn('user_preferences', 'forum_rules_accepted_at');
    for (const tabla of ['safety_alerts', 'forum_sanctions', 'forum_moderators', 'forum_reactions', 'forum_posts', 'forum_topics', 'forum_rooms', 'class_feedback_authors', 'class_feedback']) {
      await queryInterface.dropTable(tabla);
    }
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_forum_rooms_audience', 'enum_forum_moderators_audience', 'enum_forum_sanctions_kind', 'enum_safety_alerts_source', 'enum_safety_alerts_category', 'enum_safety_alerts_target_type', 'enum_safety_alerts_status']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
