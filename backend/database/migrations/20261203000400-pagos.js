'use strict';

// Parte J3: pagos de cursos del catálogo (pasarela simulada por defecto), sus eventos y las solicitudes de reembolso.
// MENTOR nunca guarda datos de tarjeta.
module.exports = {
  async up(queryInterface, Sequelize) {
    const fk = (tabla, onDelete = 'CASCADE', allowNull = false) => ({ type: Sequelize.BIGINT.UNSIGNED, allowNull, references: { model: tabla, key: 'id' }, onDelete });
    const tiempos = { created_at: { type: Sequelize.DATE, allowNull: false }, updated_at: { type: Sequelize.DATE, allowNull: false } };

    await queryInterface.createTable('payments', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      public_id: { type: Sequelize.STRING(32), allowNull: false, unique: true },
      listing_id: fk('catalog_listings', 'RESTRICT'),
      course_id: fk('courses', 'RESTRICT'),
      institution_id: fk('institutions', 'RESTRICT'),
      user_id: fk('users', 'RESTRICT'),
      payer_email: { type: Sequelize.STRING(254), allowNull: true },
      amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      currency: { type: Sequelize.ENUM('CRC', 'USD'), allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'paid', 'failed', 'refunded', 'expired'), allowNull: false, defaultValue: 'pending' },
      provider: { type: Sequelize.STRING(20), allowNull: false },
      provider_ref: { type: Sequelize.STRING(80), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      paid_at: { type: Sequelize.DATE, allowNull: true },
      failure_reason: { type: Sequelize.STRING(120), allowNull: true },
      refunded_at: { type: Sequelize.DATE, allowNull: true },
      refund_reason: { type: Sequelize.STRING(500), allowNull: true },
      receipt_number: { type: Sequelize.STRING(30), allowNull: true, unique: true },
      ...tiempos,
    });
    await queryInterface.addIndex('payments', ['user_id', 'status'], { name: 'ix_payments_user_status' });
    await queryInterface.addIndex('payments', ['institution_id', 'status', 'created_at'], { name: 'ix_payments_institution' });
    await queryInterface.addIndex('payments', ['listing_id', 'status'], { name: 'ix_payments_listing' });

    // Cada evento del proveedor se registra una sola vez: la llave única evita procesar dos veces un reintento.
    await queryInterface.createTable('payment_events', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      payment_id: fk('payments', 'CASCADE', true),
      provider: { type: Sequelize.STRING(20), allowNull: false },
      event_id: { type: Sequelize.STRING(80), allowNull: false },
      type: { type: Sequelize.STRING(40), allowNull: false },
      outcome: { type: Sequelize.STRING(40), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('payment_events', ['provider', 'event_id'], { unique: true, name: 'ux_payment_events_event' });

    await queryInterface.createTable('refund_requests', {
      id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      payment_id: fk('payments'),
      user_id: fk('users'),
      reason: { type: Sequelize.STRING(1000), allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'approved', 'rejected'), allowNull: false, defaultValue: 'pending' },
      decided_by: fk('users', 'SET NULL', true),
      decided_at: { type: Sequelize.DATE, allowNull: true },
      decision_note: { type: Sequelize.STRING(500), allowNull: true },
      ...tiempos,
    });
    await queryInterface.addIndex('refund_requests', ['payment_id', 'status'], { name: 'ix_refund_requests_payment' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('refund_requests');
    await queryInterface.dropTable('payment_events');
    await queryInterface.dropTable('payments');
    if (queryInterface.sequelize.getDialect() === 'postgres') {
      for (const tipo of ['enum_refund_requests_status', 'enum_payments_status', 'enum_payments_currency']) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${tipo}"`);
      }
    }
  },
};
