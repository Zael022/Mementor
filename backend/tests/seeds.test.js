import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, loginAs } from './helpers.js';
import { comprobarEntornoAislado, crearSemillas, DOMINIO_SEMILLAS } from '../src/services/seedService.js';
import { Institution, User } from '../src/models/index.js';
import { demoPassword } from '../src/utils/demo.js';

// Semillas de prueba (componente 22): solo en bases aisladas, con casos cruzados entre instituciones.
const ctx = {};
const modoPrevio = process.env.DEMO_MODE;

before(async () => {
  await prepareDatabase();
  // Las cuentas de prueba solo entran con el modo de prueba encendido.
  process.env.DEMO_MODE = 'on';
  ctx.resultado = await crearSemillas();
});

after(async () => {
  process.env.DEMO_MODE = modoPrevio;
  await closeDatabase();
});

const entrar = (local) => loginAs(`${local}@${DOMINIO_SEMILLAS}`, demoPassword());

test('la protección rechaza producción, bases sin sufijo y servidores gestionados', () => {
  const casos = [
    { nodeEnv: 'production', database: 'mentor_test', host: 'localhost' },
    { nodeEnv: 'development', database: 'mentor_ai', host: 'localhost' },
    { nodeEnv: 'test', database: 'postgres', host: 'localhost' },
    { nodeEnv: 'test', database: 'mentor_test', host: 'aws-0-us-east-1.pooler.supabase.com' },
  ];
  for (const caso of casos) assert.throws(() => comprobarEntornoAislado(caso), /Semillas bloqueadas/);
  assert.doesNotThrow(() => comprobarEntornoAislado({ nodeEnv: 'test', database: 'mentor_e2e', host: '127.0.0.1' }));
});

test('crea tres instituciones con todos los roles, marcadas como prueba, y no se duplica', async () => {
  assert.equal(await Institution.count({ where: { slug: ['semilla-a', 'semilla-b', 'semilla-c'] } }), 3);
  const usuarios = await User.findAll({ where: { isDemo: true }, attributes: ['email', 'role'] });
  assert.ok(usuarios.every((u) => u.email.endsWith(`@${DOMINIO_SEMILLAS}`)));
  assert.deepEqual([...new Set(usuarios.map((u) => u.role))].sort(), ['auditor', 'institution_admin', 'learner', 'platform_admin', 'student', 'teacher']);
  await assert.rejects(crearSemillas(), /ya existen/);
});

test('casos cruzados: mismo código en A y B sin mezclarse; permisos por material sembrados', async () => {
  const est1a = await entrar('estudiante1.a');
  const cursos = await est1a.get('/courses');
  assert.deepEqual(cursos.body.data.map((c) => c.title), ['Curso de semillas A']);
  const cursoA = cursos.body.data[0].id;
  const materiales = await est1a.get(`/courses/${cursoA}/materials`);
  const rol = (titulo) => materiales.body.data.find((m) => m.title === titulo).myRole;
  assert.equal(rol('Guía restringida'), 'commenter');
  assert.equal(rol('Guía abierta'), 'commenter');
  assert.equal(materiales.body.data.find((m) => m.title === 'Guía cerrada').canComment, false);
  const est2a = await entrar('estudiante2.a');
  assert.equal((await est2a.get(`/courses/${cursoA}/materials`)).body.data.find((m) => m.title === 'Guía abierta').myRole, 'viewer');
  // Sin matrícula no ve el curso; otra institución tampoco.
  assert.equal((await (await entrar('estudiante3.a')).get(`/courses/${cursoA}/materials`)).status, 403);
  assert.equal((await (await entrar('estudiante1.b')).get(`/courses/${cursoA}/materials`)).status, 404);
  assert.equal((await (await entrar('docente1.c')).get('/courses')).body.data.length, 0);
});
