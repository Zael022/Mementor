'use strict';

// Fase 4a: flags, soporte, hallazgos de auditoría, periodos y grupos de la institución.
module.exports = {
  async up(queryInterface, Sequelize) {
    const id = { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
    const ref = (tabla, nulo = false, onDelete = 'CASCADE') => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull: nulo, references: { model: tabla, key: 'id' }, onDelete });
    const fechas = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    // 30: un flag global (institution_id nulo) y, si hace falta, una excepción por institución.
    await queryInterface.createTable('feature_flags', {
      id, flag_key: { type: Sequelize.STRING(60), allowNull: false },
      description: { type: Sequelize.STRING(300), allowNull: true },
      enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      institution_id: ref('institutions', true),
      updated_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('feature_flags', ['flag_key', 'institution_id'], { unique: true, name: 'feature_flags_uno' });

    // 36: solicitudes de soporte con responsable, estado y conversación (con notas internas).
    await queryInterface.createTable('support_tickets', {
      id, institution_id: ref('institutions', true), requester_id: ref('users'), assignee_id: ref('users', true, 'SET NULL'),
      subject: { type: Sequelize.STRING(160), allowNull: false },
      category: { type: Sequelize.ENUM('access', 'content', 'technical', 'billing', 'other'), allowNull: false, defaultValue: 'other' },
      priority: { type: Sequelize.ENUM('low', 'normal', 'high'), allowNull: false, defaultValue: 'normal' },
      status: { type: Sequelize.ENUM('open', 'in_progress', 'waiting', 'resolved', 'closed'), allowNull: false, defaultValue: 'open' },
      escalated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      resolved_at: { type: Sequelize.DATE, allowNull: true },
      ...fechas,
    });
    await queryInterface.addIndex('support_tickets', ['institution_id', 'status'], { name: 'support_tickets_bandeja' });
    await queryInterface.addIndex('support_tickets', ['requester_id'], { name: 'support_tickets_persona' });
    await queryInterface.createTable('support_ticket_messages', {
      id, ticket_id: ref('support_tickets'), author_id: ref('users'),
      body: { type: Sequelize.TEXT, allowNull: false },
      internal: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...fechas,
    });
    await queryInterface.addIndex('support_ticket_messages', ['ticket_id', 'id'], { name: 'support_ticket_messages_hilo' });

    // 28: hallazgos propios de la auditoría, con alcance explícito y respuesta de la dirección.
    await queryInterface.createTable('audit_findings', {
      id, institution_id: ref('institutions'), auditor_id: ref('users'),
      title: { type: Sequelize.STRING(160), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: false },
      severity: { type: Sequelize.ENUM('low', 'medium', 'high'), allowNull: false, defaultValue: 'medium' },
      status: { type: Sequelize.ENUM('open', 'acknowledged', 'resolved'), allowNull: false, defaultValue: 'open' },
      scope_type: { type: Sequelize.ENUM('institution', 'course', 'user', 'agent', 'other'), allowNull: false },
      scope_ref: { type: Sequelize.STRING(120), allowNull: true },
      evidence_json: { type: Sequelize.JSON, allowNull: true },
      response: { type: Sequelize.TEXT, allowNull: true },
      responded_by: ref('users', true, 'SET NULL'),
      ...fechas,
    });
    await queryInterface.addIndex('audit_findings', ['institution_id', 'status'], { name: 'audit_findings_estado' });

    // 27: periodos académicos y grupos de estudiantes.
    await queryInterface.createTable('academic_periods', {
      id, institution_id: ref('institutions'),
      name: { type: Sequelize.STRING(80), allowNull: false },
      starts_on: { type: Sequelize.DATEONLY, allowNull: false },
      ends_on: { type: Sequelize.DATEONLY, allowNull: false },
      ...fechas,
    });
    await queryInterface.addIndex('academic_periods', ['institution_id', 'name'], { unique: true, name: 'academic_periods_nombre' });
    await queryInterface.createTable('student_groups', {
      id, institution_id: ref('institutions'), period_id: ref('academic_periods', true, 'SET NULL'),
      name: { type: Sequelize.STRING(80), allowNull: false },
      ...fechas,
    });
    await queryInterface.addIndex('student_groups', ['institution_id', 'name'], { unique: true, name: 'student_groups_nombre' });
    await queryInterface.createTable('student_group_members', {
      id, group_id: ref('student_groups'), user_id: ref('users'), ...fechas,
    });
    await queryInterface.addIndex('student_group_members', ['group_id', 'user_id'], { unique: true, name: 'student_group_members_uno' });
  },

  async down(queryInterface) {
    for (const tabla of ['student_group_members', 'student_groups', 'academic_periods', 'audit_findings', 'support_ticket_messages', 'support_tickets', 'feature_flags']) {
      await queryInterface.dropTable(tabla);
    }
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_support_tickets_category', 'enum_support_tickets_priority', 'enum_support_tickets_status',
        'enum_audit_findings_severity', 'enum_audit_findings_status', 'enum_audit_findings_scope_type']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
