import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app, closeDatabase, createPlatformAdmin, PASSWORD, prepareDatabase, request } from './helpers.js';
import { confirmPassword } from '../src/services/authService.js';

before(prepareDatabase);
after(closeDatabase);

test('cinco intentos de acceso simultáneos bloquean la cuenta', async () => {
  const user = await createPlatformAdmin('acceso.concurrente@prueba.test');
  await Promise.all(Array.from({ length: 5 }, () => request(app).post('/api/v1/auth/login').send({ email: user.email, password: 'ClaveIncorrecta1' })));
  await user.reload();
  assert.ok(user.lockedUntil && user.lockedUntil > new Date(), 'los cinco intentos deben bloquear la cuenta');
  assert.equal((await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD })).status, 429);
});

test('cinco confirmaciones simultáneas incorrectas bloquean la cuenta', async () => {
  const user = await createPlatformAdmin('confirmacion.concurrente@prueba.test');
  await Promise.allSettled(Array.from({ length: 5 }, () => confirmPassword(user.id, 'ClaveIncorrecta1')));
  await user.reload();
  assert.ok(user.lockedUntil && user.lockedUntil > new Date(), 'las cinco confirmaciones deben bloquear la cuenta');
});
