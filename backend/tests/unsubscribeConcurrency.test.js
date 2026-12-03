import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { closeDatabase, createPlatformAdmin, prepareDatabase } from './helpers.js';
import { NotificationUnsubscribeToken, UserPreference } from '../src/models/index.js';
import { hashToken } from '../src/utils/security.js';
import { unsubscribe } from '../src/services/notificationService.js';

before(prepareDatabase);
after(closeDatabase);

test('un enlace de baja solo se consume una vez con solicitudes simultáneas', async () => {
  const user = await createPlatformAdmin('baja.concurrente@prueba.test');
  await UserPreference.create({ userId: user.id });
  const token = randomBytes(32).toString('base64url');
  await NotificationUnsubscribeToken.create({ userId: user.id, category: 'grades', tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60000) });
  const results = await Promise.allSettled([unsubscribe(token), unsubscribe(token)]);
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(results.filter((item) => item.status === 'rejected').length, 1);
  assert.equal((await UserPreference.findByPk(user.id)).notifyGrades, 'never');
});
