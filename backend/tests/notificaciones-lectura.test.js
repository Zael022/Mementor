import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { Course, CourseTeacher, Enrollment, NotificationOutbox } from '../src/models/index.js';
import { listMyNotifications } from '../src/services/notificationService.js';

test('la bandeja requiere una sesión autenticada', async () => {
  const respuesta = await request(app).get('/api/v1/me/notifications');
  assert.equal(respuesta.status, 401);
});

test('solo consulta los avisos propios de cursos publicados con matrícula activa', async (t) => {
  const matriculas = t.mock.method(Enrollment, 'findAll', async () => [{ courseId: 8 }, { courseId: 9 }]);
  const cursos = t.mock.method(Course, 'findAll', async () => [{ id: 8, title: 'Matemática' }]);
  const filas = t.mock.method(NotificationOutbox, 'findAll', async () => [{ id: 7, courseId: 8, event: 'assignment.published', title: 'Fracciones', createdAt: new Date('2026-01-01') }]);
  const avisos = await listMyNotifications({ id: 42, role: 'student' });
  assert.deepEqual(matriculas.mock.calls[0].arguments[0].where, { studentId: 42, status: 'active' });
  assert.deepEqual(cursos.mock.calls[0].arguments[0].where, { id: [8, 9], status: 'published' });
  assert.deepEqual(filas.mock.calls[0].arguments[0].where, { userId: 42, courseId: [8] });
  assert.equal(filas.mock.calls[0].arguments[0].limit, 50);
  assert.deepEqual(avisos.map(({ id, titulo, detalle, curso }) => ({ id, titulo, detalle, curso })), [{ id: '7', titulo: 'Nueva tarea', detalle: 'Fracciones', curso: 'Matemática' }]);
});

test('docente sin cursos y roles sin cola de avisos no consultan datos de otras personas', async (t) => {
  const docentes = t.mock.method(CourseTeacher, 'findAll', async () => []);
  const filas = t.mock.method(NotificationOutbox, 'findAll', async () => { throw new Error('consulta inesperada'); });
  assert.deepEqual(await listMyNotifications({ id: 5, role: 'teacher' }), []);
  assert.deepEqual(docentes.mock.calls[0].arguments[0].where, { userId: 5 });
  assert.deepEqual(await listMyNotifications({ id: 6, role: 'institution_admin' }), []);
  assert.equal(filas.mock.callCount(), 0);
});
