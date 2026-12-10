'use strict';

// Fase 6: apuntes privados por clase (15), historial de reuniones (20) y sala de video propia con LiveKit (14),
// esta última detrás de la flag «video_livekit», que nace apagada.
module.exports = {
  async up(queryInterface, Sequelize) {
    // 15: el apunte personal puede pertenecer a una clase; uno por persona y clase. Si la clase se borra, el apunte queda.
    await queryInterface.addColumn('personal_notes', 'session_id', {
      type: Sequelize.BIGINT.UNSIGNED, allowNull: true, references: { model: 'class_sessions', key: 'id' }, onDelete: 'SET NULL',
    });
    await queryInterface.addIndex('personal_notes', ['user_id', 'session_id'], { unique: true, name: 'personal_notes_clase_unica' });

    // 14: «external» = enlace de Meet/Zoom de siempre; «livekit» = sala dentro de MENTOR.
    await queryInterface.addColumn('class_sessions', 'video_provider', { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'external' });

    const ahora = new Date();
    const [existe] = await queryInterface.sequelize.query("SELECT id FROM feature_flags WHERE flag_key = 'video_livekit' AND institution_id IS NULL");
    if (!existe.length) {
      await queryInterface.bulkInsert('feature_flags', [{
        flag_key: 'video_livekit', enabled: false, institution_id: null, updated_by: null, created_at: ahora, updated_at: ahora,
        description: 'Sala de video dentro de MENTOR con LiveKit (pruebas). Necesita LIVEKIT_URL, LIVEKIT_API_KEY y LIVEKIT_API_SECRET en el servidor.',
      }]);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('feature_flags', { flag_key: 'video_livekit' });
    await queryInterface.removeColumn('class_sessions', 'video_provider');
    await queryInterface.removeIndex('personal_notes', 'personal_notes_clase_unica');
    await queryInterface.removeColumn('personal_notes', 'session_id');
  },
};
