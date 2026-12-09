import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse } from './helpers.js';

// Permisos por material (componentes 09–11): dueño, editor, comentarista y lector; sin delegación y aislado por institución.
const ctx = {};

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.permisos@prueba.test');
  ctx.platform = await loginAs('operador.permisos@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Permisos A');
  ctx.b = await setupInstitution(ctx.platform, 'Permisos B');
  const { courseId } = await setupCourse(ctx.a, 'PER-1');
  ctx.courseId = courseId;
  // Segundo docente asignado al curso y segunda estudiante matriculada.
  ctx.coDocente = await ctx.a.invite(ctx.a.admin, '/users', { email: 'codocente.permisos@prueba.test', displayName: 'Co Docente', role: 'teacher' });
  await ctx.a.admin.post(`/courses/${courseId}/teachers`, { userId: ctx.coDocente.user.id });
  ctx.alumna = await ctx.a.invite(ctx.a.admin, '/users', { email: 'alumna.permisos@prueba.test', displayName: 'Alumna Dos', role: 'student' });
  await ctx.a.teacher.post(`/courses/${courseId}/enrollments`, { studentId: ctx.alumna.user.id });
  // Archivo subido por el docente principal: él es el dueño.
  const subida = await ctx.a.teacher.agent.post(`/api/v1/courses/${courseId}/materials/upload`).set('x-csrf-token', ctx.a.teacher.csrf)
    .field('title', 'Guía de permisos').attach('file', Buffer.from('contenido de la guía'), { filename: 'guia.txt', contentType: 'text/plain' });
  assert.equal(subida.status, 201, JSON.stringify(subida.body));
  ctx.materialId = subida.body.data.id;
  assert.equal(subida.body.data.myRole, 'owner');
});

after(closeDatabase);

const material = (sesion) => sesion.get(`/courses/${ctx.courseId}/materials`).then((res) => res.body.data.find((m) => m.id === ctx.materialId));
const permiso = (sesion, userId, role) => sesion.put(`/materials/${ctx.materialId}/permissions/${userId}`, { role });

test('roles por defecto: dueño, editor (docente del curso) y comentarista (estudiante)', async () => {
  assert.equal((await material(ctx.a.teacher)).myRole, 'owner');
  assert.equal((await material(ctx.coDocente)).myRole, 'editor');
  const deAlumno = await material(ctx.a.student);
  assert.equal(deAlumno.myRole, 'commenter');
  assert.equal(deAlumno.canComment, true);
  assert.equal(deAlumno.canManage, false);
  assert.equal((await material(ctx.a.admin)).myRole, 'owner');
});

test('el lector siempre lee y descarga, pero no comenta', async () => {
  const res = await permiso(ctx.a.teacher, ctx.a.student.user.id, 'viewer');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const visto = await material(ctx.a.student);
  assert.equal(visto.myRole, 'viewer');
  assert.equal(visto.canComment, false);
  const descarga = await ctx.a.student.get(`/materials/${ctx.materialId}/download`);
  assert.equal(descarga.status, 200);
  assert.equal(descarga.text, 'contenido de la guía');
  const comentario = await ctx.a.student.post(`/materials/${ctx.materialId}/comments`, { body: 'Tengo una duda.' });
  assert.equal(comentario.status, 403);
  // Revocar devuelve al rol por defecto: vuelve a comentar.
  const revocado = await ctx.a.teacher.delete(`/materials/${ctx.materialId}/permissions/${ctx.a.student.user.id}`);
  assert.equal(revocado.status, 200);
  const otraVez = await ctx.a.student.post(`/materials/${ctx.materialId}/comments`, { body: 'Ahora sí puedo comentar.' });
  assert.equal(otraVez.status, 201, JSON.stringify(otraVez.body));
});

test('el editor edita y modera, pero no delega permisos ni cambia la política', async () => {
  const titulo = await ctx.coDocente.patch(`/materials/${ctx.materialId}`, { title: 'Guía revisada' });
  assert.equal(titulo.status, 200, JSON.stringify(titulo.body));
  assert.equal(titulo.body.data.title, 'Guía revisada');
  assert.equal((await permiso(ctx.coDocente, ctx.alumna.user.id, 'viewer')).status, 403);
  assert.equal((await ctx.coDocente.delete(`/materials/${ctx.materialId}/permissions/${ctx.a.student.user.id}`)).status, 403);
  assert.equal((await ctx.coDocente.patch(`/materials/${ctx.materialId}`, { commentPolicy: 'closed' })).status, 403);
  assert.equal((await ctx.coDocente.get(`/materials/${ctx.materialId}/members`)).status, 403);
  // Ve la lista de permisos, sin poder administrarla.
  const lista = await ctx.coDocente.get(`/materials/${ctx.materialId}/permissions`);
  assert.equal(lista.status, 200);
  assert.equal(lista.body.data.canManage, false);
  // Modera: oculta el comentario de la estudiante; ella ya no lo ve, la moderación sí.
  const comentarios = await ctx.coDocente.get(`/materials/${ctx.materialId}/comments`);
  const id = comentarios.body.data.comments[0].id;
  assert.equal((await ctx.coDocente.post(`/material-comments/${id}/hide`, {})).status, 200);
  const deAlumno = await ctx.a.student.get(`/materials/${ctx.materialId}/comments`);
  assert.equal(deAlumno.body.data.comments.length, 0);
  const deModeracion = await ctx.coDocente.get(`/materials/${ctx.materialId}/comments`);
  assert.equal(deModeracion.body.data.comments[0].hidden, true);
  // La estudiante no puede ocultar ni borrar comentarios ajenos.
  const propio = await ctx.alumna.post(`/materials/${ctx.materialId}/comments`, { body: 'Comentario de Alumna Dos.' });
  assert.equal((await ctx.a.student.delete(`/material-comments/${propio.body.data.id}`)).status, 403);
  assert.equal((await ctx.alumna.delete(`/material-comments/${propio.body.data.id}`)).status, 204);
});

test('un docente limitado a lector no puede quitar el material', async () => {
  assert.equal((await permiso(ctx.a.teacher, ctx.coDocente.user.id, 'viewer')).status, 200);
  assert.equal((await ctx.coDocente.delete(`/materials/${ctx.materialId}`)).status, 403);
  assert.equal((await ctx.coDocente.patch(`/materials/${ctx.materialId}`, { title: 'No debería' })).status, 403);
  await ctx.a.teacher.delete(`/materials/${ctx.materialId}/permissions/${ctx.coDocente.user.id}`);
});

test('política de comentarios: restringida y cerrada', async () => {
  assert.equal((await ctx.a.teacher.patch(`/materials/${ctx.materialId}`, { commentPolicy: 'restricted' })).status, 200);
  assert.equal((await ctx.alumna.post(`/materials/${ctx.materialId}/comments`, { body: 'Sin permiso.' })).status, 403);
  assert.equal((await permiso(ctx.a.teacher, ctx.alumna.user.id, 'commenter')).status, 200);
  assert.equal((await ctx.alumna.post(`/materials/${ctx.materialId}/comments`, { body: 'Con permiso explícito.' })).status, 201);
  assert.equal((await ctx.a.teacher.patch(`/materials/${ctx.materialId}`, { commentPolicy: 'closed' })).status, 200);
  assert.equal((await ctx.alumna.post(`/materials/${ctx.materialId}/comments`, { body: 'Cerrado.' })).status, 403);
  // El estudiante no puede ser editor; los datos personales se bloquean.
  assert.equal((await permiso(ctx.a.teacher, ctx.alumna.user.id, 'editor')).status, 422);
  await ctx.a.teacher.patch(`/materials/${ctx.materialId}`, { commentPolicy: 'course' });
  const conCorreo = await ctx.alumna.post(`/materials/${ctx.materialId}/comments`, { body: 'Escríbeme a alguien@correo.com' });
  assert.equal(conCorreo.status, 422);
});

test('aislamiento: otra institución no ve, no comenta ni recibe permisos', async () => {
  assert.equal((await ctx.b.student.get(`/materials/${ctx.materialId}/download`)).status, 404);
  assert.equal((await ctx.b.student.get(`/materials/${ctx.materialId}/comments`)).status, 404);
  assert.equal((await ctx.b.teacher.put(`/materials/${ctx.materialId}/permissions/${ctx.b.teacher.user.id}`, { role: 'editor' })).status, 404);
  assert.equal((await ctx.b.admin.get(`/materials/${ctx.materialId}/permissions`)).status, 404);
  // Una persona de otra institución no se puede agregar.
  assert.equal((await permiso(ctx.a.teacher, ctx.b.student.user.id, 'viewer')).status, 422);
  // Rol inválido y campos de más: 422.
  assert.equal((await permiso(ctx.a.teacher, ctx.alumna.user.id, 'owner')).status, 422);
  assert.equal((await ctx.a.teacher.patch(`/materials/${ctx.materialId}`, { uploadedBy: 1 })).status, 422);
});

test('los cambios quedan en la bitácora', async () => {
  const res = await ctx.a.admin.get('/audit-logs?limit=100');
  const acciones = new Set(res.body.data.map((fila) => fila.action));
  for (const accion of ['material.permission_granted', 'material.permission_revoked', 'material.comment_policy_changed', 'material_comment.hidden']) {
    assert.ok(acciones.has(accion), `Falta ${accion}`);
  }
});

test('bitácora con filtros: grupo de acciones, persona, resultado y aislamiento', async () => {
  const grupo = await ctx.a.admin.get('/audit-logs?action=material.&limit=100');
  assert.equal(grupo.status, 200, JSON.stringify(grupo.body));
  assert.ok(grupo.body.data.length >= 4);
  assert.ok(grupo.body.data.every((fila) => fila.action.startsWith('material.') && fila.outcome === 'success'));
  const exacta = await ctx.a.admin.get('/audit-logs?action=material.permission_revoked');
  assert.ok(exacta.body.data.every((fila) => fila.action === 'material.permission_revoked'));
  const porPersona = await ctx.a.admin.get(`/audit-logs?actorId=${ctx.coDocente.user.id}`);
  assert.ok(porPersona.body.data.length > 0);
  assert.ok(porPersona.body.data.every((fila) => fila.actor.id === ctx.coDocente.user.id));
  assert.equal((await ctx.a.admin.get('/audit-logs?outcome=failure')).body.data.length, 0);
  const futuro = await ctx.a.admin.get(`/audit-logs?from=${encodeURIComponent(new Date(Date.now() + 86400000).toISOString())}`);
  assert.equal(futuro.body.data.length, 0);
  const opciones = await ctx.a.admin.get('/audit-logs/filters');
  assert.ok(opciones.body.data.actions.includes('material.permission_granted'));
  assert.ok(opciones.body.data.actors.some((p) => p.id === ctx.coDocente.user.id));
  // La otra institución no ve nada de esto, aunque filtre por la misma persona.
  const ajena = await ctx.b.admin.get(`/audit-logs?actorId=${ctx.coDocente.user.id}`);
  assert.equal(ajena.body.data.length, 0);
  assert.equal((await ctx.b.admin.get('/audit-logs/filters')).body.data.actions.includes('material.permission_granted'), false);
  assert.equal((await ctx.a.admin.get('/audit-logs?institutionId=1')).status, 422);
  assert.equal((await ctx.a.admin.get("/audit-logs?action=x' OR 1=1")).status, 422);
  assert.equal((await ctx.a.student.get('/audit-logs/filters')).status, 403);
});
