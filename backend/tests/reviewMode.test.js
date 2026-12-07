import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewAccountAllowed, reviewModeEnabled } from '../src/utils/reviewMode.js';

test('el modo de revisión se enciende solo con REVIEW_MODE=on, también en producción', () => {
  const anterior = process.env.REVIEW_MODE;
  try {
    process.env.REVIEW_MODE = 'on';
    assert.equal(reviewModeEnabled(), true);
    // Una cuenta de revisión con un perfil retirado (Admin. de plataforma) ya no vale; una cuenta normal siempre.
    assert.equal(reviewAccountAllowed({ reviewerGroupId: 4, role: 'teacher' }), true);
    assert.equal(reviewAccountAllowed({ reviewerGroupId: 4, role: 'platform_admin' }), false);
    assert.equal(reviewAccountAllowed({ reviewerGroupId: null, role: 'platform_admin' }), true);
    for (const valor of ['off', '', 'ON', undefined]) {
      if (valor === undefined) delete process.env.REVIEW_MODE; else process.env.REVIEW_MODE = valor;
      assert.equal(reviewModeEnabled(), false);
      assert.equal(reviewAccountAllowed({ reviewerGroupId: 4, role: 'teacher' }), false);
    }
  } finally {
    if (anterior === undefined) delete process.env.REVIEW_MODE; else process.env.REVIEW_MODE = anterior;
  }
});
