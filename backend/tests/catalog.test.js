import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDatabase, closeDatabase, createPlatformAdmin, loginAs, setupInstitution, setupCourse, publishLesson, app, request, PASSWORD } from './helpers.js';
import { User } from '../src/models/index.js';
import { hashPassword } from '../src/utils/security.js';

// Parte J2: catálogo público, ficha propuesta por el docente y publicada por la administración, matrícula del aprendiz.
const ctx = {};
const anonimo = (ruta) => request(app).get(`/api/v1${ruta}`);
const FICHA = {
  summary: 'Aprende fracciones desde cero con ejemplos de la vida diaria.', description: 'Curso abierto para repasar fracciones, decimales y porcentajes paso a paso.',
  objectives: 'Sumar y restar fracciones; convertir a decimales.', targetAudience: 'Personas adultas que quieren repasar matemática básica.',
  modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, priceAmount: 0, currency: 'CRC',
};

async function aprendiz(email, extra = {}) {
  await User.create({ email, displayName: `Aprendiz ${email.split('@')[0]}`, role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(PASSWORD),
    publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05', ...extra });
  return loginAs(email);
}

before(async () => {
  await prepareDatabase();
  await createPlatformAdmin('operador.catalogo@prueba.test');
  ctx.platform = await loginAs('operador.catalogo@prueba.test');
  ctx.a = await setupInstitution(ctx.platform, 'Catalogo A');
  ctx.b = await setupInstitution(ctx.platform, 'Catalogo B');
  ({ courseId: ctx.internoId } = await setupCourse(ctx.a, 'INT-1'));
  ({ courseId: ctx.otroId } = await setupCourse(ctx.b, 'INT-B'));
  // Curso aparte para el público, con contenido publicado y sin matrículas.
  const curso = await ctx.a.teacher.post('/courses', { code: 'PUB-1', title: 'Fracciones para todas las personas' });
  ctx.publicoId = curso.body.data.id;
  const modulo = await ctx.a.teacher.post(`/courses/${ctx.publicoId}/modules`, { title: 'Fracciones básicas' });
  const tema = await ctx.a.teacher.post(`/modules/${modulo.body.data.id}/topics`, { title: 'Qué es una fracción' });
  ctx.leccionId = await publishLesson(ctx.a.teacher, tema.body.data.id, 'Partes de una fracción', 'Contenido SECRETO de la lección.');
  await ctx.a.teacher.patch(`/courses/${ctx.publicoId}`, { status: 'published' });
  ctx.ana = await aprendiz('ana.catalogo@prueba.test');
  ctx.beto = await aprendiz('beto.catalogo@prueba.test');
  ctx.joven = await aprendiz('joven.catalogo@prueba.test', { guardianStatus: 'pending', birthDate: '2011-01-01' });
});

after(closeDatabase);

test('solo la administración marca un curso como público, y nunca uno con matrículas', async () => {
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.publicoId}/audience`, { audience: 'public' })).status, 403);
  assert.equal((await ctx.a.admin.put(`/courses/${ctx.internoId}/audience`, { audience: 'public' })).body.error.code, 'HAS_ENROLLMENTS');
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.internoId}/listing`, FICHA)).body.error.code, 'NOT_PUBLIC');
  const marcado = await ctx.a.admin.put(`/courses/${ctx.publicoId}/audience`, { audience: 'public' });
  assert.equal(marcado.status, 200);
  // Un curso público no recibe matrículas institucionales.
  const directo = await ctx.a.teacher.post(`/courses/${ctx.publicoId}/enrollments`, { studentId: ctx.a.student.user.id });
  assert.equal(directo.body.error.code, 'PUBLIC_COURSE');
});

test('el docente propone la ficha y la administración la revisa', async () => {
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, priceAmount: 5000 })).status, 422); // falta reembolso
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, selfPaced: false })).status, 422); // falta inicio
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, modality: 'in_person' })).status, 422); // falta sede
  const guardada = await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, FICHA);
  assert.equal(guardada.status, 200, JSON.stringify(guardada.body));
  assert.equal(guardada.body.data.status, 'draft');
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.publicoId}/listing/submit`)).body.data.status, 'pending');
  assert.equal((await ctx.a.teacher.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'publish' })).status, 403);
  assert.equal((await anonimo('/catalog')).body.data.length, 0);
  assert.equal((await ctx.a.admin.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'reject' })).status, 422);
  const rechazo = await ctx.a.admin.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'reject', note: 'Agrega la duración estimada.' });
  assert.equal(rechazo.body.data.status, 'rejected');
  assert.equal((await ctx.a.teacher.get(`/courses/${ctx.publicoId}/listing`)).body.data.listing.reviewNote, 'Agrega la duración estimada.');
  assert.equal((await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, durationHours: 12 })).body.data.status, 'draft');
  await ctx.a.teacher.post(`/courses/${ctx.publicoId}/listing/submit`);
  const pendientes = await ctx.a.admin.get('/institution/catalog-listings?status=pending');
  assert.equal(pendientes.body.data.length, 1);
  assert.equal((await ctx.a.admin.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'publish' })).body.data.status, 'published');
  // La otra institución no ve ni toca la ficha.
  assert.equal((await ctx.b.admin.get(`/courses/${ctx.publicoId}/listing`)).status, 404);
});

test('el catálogo se lee sin sesión y muestra solo títulos del temario', async () => {
  const lista = await anonimo('/catalog');
  assert.equal(lista.status, 200);
  assert.equal(lista.body.data.length, 1);
  const tarjeta = lista.body.data[0];
  assert.equal(tarjeta.title, 'Fracciones para todas las personas');
  assert.equal(tarjeta.institution, 'Institución Catalogo A');
  assert.equal(tarjeta.priceAmount, 0);
  ctx.fichaId = tarjeta.id;
  assert.equal((await anonimo('/catalog?q=fracciones&price=free')).body.data.length, 1);
  assert.equal((await anonimo('/catalog?price=paid')).body.data.length, 0);
  assert.equal((await anonimo('/catalog?q=historia')).body.data.length, 0);
  const detalle = await anonimo(`/catalog/${ctx.fichaId}`);
  assert.deepEqual(detalle.body.data.syllabus, [{ title: 'Fracciones básicas', topics: ['Qué es una fracción'] }]);
  assert.deepEqual(detalle.body.data.teachers, ['Docente Catalogo A']);
  assert.equal(detalle.body.data.viewer.reason, 'login');
  const texto = JSON.stringify(detalle.body);
  assert.ok(!texto.includes('SECRETO') && !texto.includes('@prueba.test'), 'no expone contenido ni correos');
  // Los cursos internos nunca aparecen.
  assert.ok(!JSON.stringify(lista.body).includes('INT-1'));
});

test('matrícula del aprendiz: cuenta habilitada, gratis y con cupo', async () => {
  assert.equal((await ctx.a.student.post(`/catalog/${ctx.fichaId}/enroll`)).status, 403);
  assert.equal((await ctx.joven.post(`/catalog/${ctx.fichaId}/enroll`)).body.error.code, 'GUARDIAN_PENDING');
  assert.equal((await ctx.joven.get(`/catalog/${ctx.fichaId}`)).body.data.viewer.reason, 'guardian');
  assert.equal((await ctx.ana.get(`/catalog/${ctx.fichaId}`)).body.data.viewer.canEnroll, true);
  // Antes de matricularse no ve el curso.
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}`)).status, 404);
  assert.equal((await ctx.ana.post(`/catalog/${ctx.fichaId}/enroll`)).status, 201);
  assert.equal((await ctx.ana.post(`/catalog/${ctx.fichaId}/enroll`)).body.error.code, 'ALREADY_ENROLLED');
  assert.equal((await ctx.ana.get(`/catalog/${ctx.fichaId}`)).body.data.viewer.reason, 'enrolled');
  // Con cupo de 1, la segunda persona no entra.
  await ctx.a.admin.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, capacity: 1 });
  assert.equal((await ctx.beto.post(`/catalog/${ctx.fichaId}/enroll`)).body.error.code, 'COURSE_FULL');
  assert.equal((await anonimo(`/catalog/${ctx.fichaId}`)).body.data.seatsLeft, 0);
});

test('el aprendiz cursa su curso público y nada más', async () => {
  const cursos = await ctx.ana.get('/courses');
  assert.deepEqual(cursos.body.data.map((curso) => curso.id), [ctx.publicoId]);
  const detalle = await ctx.ana.get(`/courses/${ctx.publicoId}`);
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body.data.canEdit, false);
  assert.ok(!JSON.stringify(detalle.body).includes('@prueba.test'));
  const leccion = await ctx.ana.get(`/lessons/${ctx.leccionId}`);
  assert.equal(leccion.status, 200);
  assert.equal(leccion.body.data.completed, false);
  assert.equal((await ctx.ana.post(`/lessons/${ctx.leccionId}/complete`)).status, 200);
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}/materials`)).status, 200);
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}`)).body.data.modules[0].topics[0].lessons[0].completed, true);
  // Nada interno: ni el curso interno, ni otra institución, ni la escritura.
  assert.equal((await ctx.ana.get(`/courses/${ctx.internoId}`)).status, 404);
  assert.equal((await ctx.ana.get(`/courses/${ctx.otroId}`)).status, 404);
  assert.equal((await ctx.ana.patch(`/courses/${ctx.publicoId}`, { title: 'X' })).status, 403);
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}/enrollments`)).status, 403);
  assert.equal((await ctx.ana.get('/users')).status, 403);
});

test('cursos con precio: se pagan, no se matriculan directo', async () => {
  await ctx.a.admin.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, priceAmount: 15000, refundPolicy: 'Reembolso completo en los primeros 7 días.' });
  assert.equal((await anonimo('/catalog?price=paid')).body.data[0].priceAmount, 15000);
  await ctx.a.admin.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, priceAmount: 15000, capacity: 5, refundPolicy: 'Reembolso completo en los primeros 7 días.' });
  assert.equal((await ctx.beto.get(`/catalog/${ctx.fichaId}`)).body.data.viewer.needsPayment, true);
  assert.equal((await ctx.beto.post(`/catalog/${ctx.fichaId}/enroll`)).body.error.code, 'PAYMENT_REQUIRED');
  await ctx.a.admin.put(`/courses/${ctx.publicoId}/listing`, FICHA);
});

test('si el docente cambia una ficha publicada, vuelve a revisión', async () => {
  const cambio = await ctx.a.teacher.put(`/courses/${ctx.publicoId}/listing`, { ...FICHA, summary: 'Resumen nuevo del curso de fracciones.' });
  assert.equal(cambio.body.data.status, 'pending');
  assert.equal((await anonimo('/catalog')).body.data.length, 0);
  // La persona matriculada sigue en su curso.
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}`)).status, 200);
  await ctx.a.admin.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'publish' });
  assert.equal((await anonimo('/catalog')).body.data.length, 1);
});

test('la plataforma oculta una ficha con motivo y la institución no puede saltárselo', async () => {
  assert.equal((await ctx.a.admin.get('/platform/catalog-listings')).status, 403);
  assert.equal((await ctx.platform.post(`/platform/catalog-listings/${ctx.fichaId}/moderate`, { action: 'hide' })).status, 422);
  const oculta = await ctx.platform.post(`/platform/catalog-listings/${ctx.fichaId}/moderate`, { action: 'hide', reason: 'Promete un título oficial que no existe.' });
  assert.equal(oculta.body.data.status, 'hidden');
  assert.equal((await anonimo(`/catalog/${ctx.fichaId}`)).status, 404);
  assert.equal((await ctx.a.admin.post(`/courses/${ctx.publicoId}/listing/review`, { decision: 'publish' })).body.error.code, 'HIDDEN');
  assert.equal((await ctx.a.teacher.get(`/courses/${ctx.publicoId}/listing`)).body.data.listing.hiddenReason, 'Promete un título oficial que no existe.');
  // La plataforma no ve datos académicos: solo la ficha.
  const lista = await ctx.platform.get('/platform/catalog-listings');
  assert.equal(lista.body.data[0].status, 'hidden');
  assert.equal((await ctx.platform.get(`/courses/${ctx.publicoId}`)).status, 404);
  await ctx.platform.post(`/platform/catalog-listings/${ctx.fichaId}/moderate`, { action: 'restore' });
  assert.equal((await anonimo(`/catalog/${ctx.fichaId}`)).status, 200);
});

test('salir del curso y volver a interno', async () => {
  assert.equal((await ctx.a.admin.put(`/courses/${ctx.publicoId}/audience`, { audience: 'internal' })).body.error.code, 'HAS_ENROLLMENTS');
  assert.equal((await ctx.ana.delete(`/catalog/enrollments/${ctx.publicoId}`)).status, 204);
  assert.equal((await ctx.ana.get(`/courses/${ctx.publicoId}`)).status, 404);
  assert.equal((await ctx.a.admin.put(`/courses/${ctx.publicoId}/audience`, { audience: 'internal' })).status, 200);
  assert.equal((await anonimo('/catalog')).body.data.length, 0);
  assert.equal((await ctx.a.teacher.get(`/courses/${ctx.publicoId}/listing`)).body.data.listing.status, 'draft');
});
