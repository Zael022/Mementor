import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewModeEnabled } from '../src/utils/reviewMode.js';

test('el modo de revisión exige habilitación explícita y una base de pruebas', () => {
  const anterior = { ...process.env };
  try {
    process.env.REVIEW_MODE = 'on';
    delete process.env.TEST_DATABASE_URL;
    process.env.NODE_ENV = 'production';
    process.env.TEST_DB_NAME = 'mentor_test';
    assert.equal(reviewModeEnabled(), false);
    process.env.NODE_ENV = 'test';
    process.env.TEST_DB_NAME = 'mentor';
    assert.equal(reviewModeEnabled(), false);
    process.env.TEST_DB_NAME = 'mentor_e2e';
    assert.equal(reviewModeEnabled(), true);
    process.env.REVIEW_MODE = 'off';
    assert.equal(reviewModeEnabled(), false);
  } finally {
    for (const clave of ['REVIEW_MODE', 'NODE_ENV', 'TEST_DB_NAME', 'TEST_DATABASE_URL']) {
      if (anterior[clave] === undefined) delete process.env[clave];
      else process.env[clave] = anterior[clave];
    }
  }
});
