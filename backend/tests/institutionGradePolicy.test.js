import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Sequelize } from 'sequelize';
import { sequelize } from '../src/models/index.js';
import { activate, closeDatabase, createPlatformAdmin, loginAs, prepareDatabase } from './helpers.js';

const ctx = {};
const require = createRequire(import.meta.url);
before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.politica@prueba.test');
  const platform = await loginAs('operador.politica@prueba.test');
  const institution = await platform.post('/institutions', { name: 'Institución temporal política' });
  const invitation = await platform.post(`/institutions/${institution.body.data.id}/admins`, { email: 'admin.politica@prueba.test', displayName: 'Administración' });
  await activate(invitation.body.data.invitationToken);
  ctx.admin = await loginAs('admin.politica@prueba.test');
  const teacher = await ctx.admin.post('/users', { email: 'docente.politica@prueba.test', displayName: 'Docente', role: 'teacher' });
  await activate(teacher.body.data.invitationToken);
  ctx.teacher = await loginAs('docente.politica@prueba.test');
});
after(async () => { await closeDatabase(); });

test('solo la administración cambia la política institucional y queda auditado', async () => {
  const defaults = await ctx.admin.get('/institution/grade-settings');
  assert.deepEqual(defaults.body.data, { scale: 10, rounding: 'unit', passingPct: 70 });
  assert.equal((await ctx.teacher.get('/institution/grade-settings')).status, 403);
  assert.equal((await ctx.admin.put('/institution/grade-settings', { scale: 100, rounding: 'unit', passingPct: 101 })).status, 422);
  const result = await ctx.admin.put('/institution/grade-settings', { scale: 100, rounding: 'half', passingPct: 75 });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { scale: 100, rounding: 'half', passingPct: 75 });
  assert.equal((await ctx.admin.get('/audit-logs')).body.data.some((row) => row.action === 'institution.grade_policy_changed'), true);
});

test('la migración de política admite down y up sin borrar instituciones', async () => {
  const migration = require('../database/migrations/20261204000100-politica-nota-institucion.js');
  const query = sequelize.getQueryInterface();
  const [before] = await sequelize.query('SELECT COUNT(*) AS total FROM institutions');
  await migration.down(query, Sequelize);
  try {
    assert.equal((await query.describeTable('institutions')).grade_scale, undefined);
  } finally {
    await migration.up(query, Sequelize);
  }
  const [after] = await sequelize.query('SELECT COUNT(*) AS total FROM institutions');
  assert.equal(Number(after[0].total), Number(before[0].total));
  assert.ok((await query.describeTable('institutions')).grade_scale);
});

test('las migraciones de notas se revierten y reaplican conservando cursos archivados', async () => {
  const created = await ctx.admin.post('/courses', { code: 'ARCHIVO-TEST', title: 'Curso temporal archivado' });
  assert.equal(created.status, 201);
  assert.equal((await ctx.admin.patch(`/courses/${created.body.data.id}`, { status: 'archived' })).status, 200);
  const names = ['20261204000100-politica-nota-institucion.js', '20261204000200-cierre-notas.js', '20261204000300-auditoria-redondeo.js', '20261204000400-proteger-notas-archivadas.js'];
  const migrations = names.map((name) => require(`../database/migrations/${name}`));
  const query = sequelize.getQueryInterface();
  for (const migration of [...migrations].reverse()) await migration.down(query, Sequelize);
  try {
    assert.equal((await query.describeTable('courses')).grade_legacy_locked, undefined);
  } finally {
    for (const migration of migrations) await migration.up(query, Sequelize);
  }
  const [rows] = await sequelize.query('SELECT status, grade_legacy_locked AS locked FROM courses WHERE id = :id', { replacements: { id: created.body.data.id } });
  assert.equal(rows[0].status, 'archived');
  assert.equal(Number(rows[0].locked), 1);
});
