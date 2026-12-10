import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, invitarPersona, prepararCurso, sesion } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Parte C: un estudiante da retroalimentación (con el minuto del video) y el docente la ve sin nombre.
test('retroalimentación anónima de una lección con video', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const curso = await prepararCurso('Retro');
  const docenteApi = await sesion(curso.docente);
  const modulo = await docenteApi.post(`/courses/${curso.cursoId}/modules`, { title: 'Repaso' });
  const tema = await docenteApi.post(`/modules/${modulo.id}/topics`, { title: 'Video' });
  const leccion = await docenteApi.post(`/topics/${tema.id}/lessons`, { title: 'Video de fracciones', bodyMd: 'Mira el video.', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  await docenteApi.patch(`/lessons/${leccion.id}`, { status: 'published' });

  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto(`/estudiante/lecciones/${leccion.id}`);
  await estudiante.getByRole('button', { name: 'Dar retroalimentación' }).click();
  await estudiante.getByLabel('No entendí una parte').check();
  await estudiante.getByLabel('Minuto del video (opcional)').fill('12:30');
  await estudiante.getByLabel('Comentario (opcional)').fill('No entendí cómo simplificar.');
  const accesibilidad = await new AxeBuilder({ page: estudiante }).include('.retroalimentacion').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await estudiante.getByRole('button', { name: 'Enviar' }).click();
  await expect(estudiante.locator('.retroalimentacion').getByText(/Tu docente la verá sin tu nombre/)).toBeVisible();

  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, curso.docente);
  await docente.goto(`/docente/cursos/${curso.cursoId}/retroalimentacion`);
  await docente.getByRole('button', { name: 'Video de fracciones' }).click();
  await expect(docente.getByText('No entendí cómo simplificar.')).toBeVisible();
  await expect(docente.getByText(/no se muestran promedios/)).toBeVisible();
  await expect(docente.locator('main')).not.toContainText('Estudiante Retro');
  await contextoEstudiante.close();
  await contextoDocente.close();
});

// Un mensaje reportado llega a la dirección sin contenido; abrirlo pide un motivo y queda en la bitácora.
test('reporte en la sala de estudiantes y apertura auditada', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const curso = await prepararCurso('Foro');
  const autor = await invitarPersona(curso, { email: `autor.${Date.now().toString(36)}@e2e.test`, displayName: 'Autor del mensaje' });
  await autor.post('/forums/rules/accept');
  const tema = await autor.post('/forums/rooms/institucion/topics', { title: 'Grupo de estudio', body: 'Nadie quiere estudiar contigo, no vengas.' });

  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto('/foros');
  await estudiante.getByRole('button', { name: 'Acepto las reglas' }).click();
  await estudiante.getByRole('link', { name: 'Grupo de estudio' }).click();
  await expect(estudiante).toHaveURL(new RegExp(`/foros/temas/${tema.topicId}`));
  await estudiante.getByRole('button', { name: 'Reportar' }).click();
  await estudiante.getByLabel('Detalle (opcional)').fill('Me está excluyendo.');
  await estudiante.getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(estudiante.getByText('Enviado a revisión. Gracias.')).toBeVisible();

  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrar(admin, curso.admin);
  await admin.goto('/admin/alertas');
  await expect(admin.getByText('Acoso o bullying')).toBeVisible();
  await expect(admin.locator('main')).not.toContainText('Nadie quiere estudiar');
  const accesibilidad = await new AxeBuilder({ page: admin }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await admin.getByRole('button', { name: 'Abrir alerta' }).click();
  await admin.getByLabel('Motivo para abrirla').fill('Reporte de exclusión en la sala.');
  await admin.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(admin.getByText('Nadie quiere estudiar contigo, no vengas.')).toBeVisible();

  await admin.goto('/admin/auditoria');
  await expect(admin.locator('.linea-tiempo').getByText(/safety_alert\.opened|Apertura de alerta/).first()).toBeVisible();
  await contextoEstudiante.close();
  await contextoAdmin.close();
});
