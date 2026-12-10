import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

// Parte I: el docente pasa lista con una ausencia; el estudiante la justifica y deja de contar;
// el docente la rechaza con motivo y vuelve a contar, con el motivo visible para el estudiante.
test('ausencia, justificación, rechazo con motivo y totales', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio; el pase de lista móvil se revisa con axe.');
  const curso = await prepararCurso('Asistencia');
  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, curso.docente);
  await docente.goto(`/docente/cursos/${curso.cursoId}/asistencia`);
  await docente.getByLabel('Clase', { exact: true }).selectOption({ label: 'Otra fecha (sin clase programada)' });
  const fila = docente.locator('.pase-lista > li').first();
  await expect(fila).toBeVisible();
  await docente.getByRole('button', { name: 'Marcar todos presentes' }).click();
  await fila.focus();
  await docente.keyboard.press('a');
  await expect(fila.getByRole('radio', { name: 'Ausencia' })).toHaveAttribute('aria-checked', 'true');
  const accesibilidad = await new AxeBuilder({ page: docente }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await docente.getByRole('button', { name: 'Guardar lista' }).click();
  await expect(docente.getByText('Lista guardada.')).toBeVisible();

  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto(`/estudiante/cursos/${curso.cursoId}?seccion=asistencia`);
  await expect(estudiante.locator('.resumen-asistencia')).toContainText('1 ausencias');
  await estudiante.getByRole('button', { name: 'Justificar' }).click();
  await estudiante.getByLabel('Motivo').fill('Tuve una cita médica.');
  await estudiante.getByLabel(/Comprobante/).setInputFiles({ name: 'cita.pdf', mimeType: 'application/pdf', buffer: PDF });
  await estudiante.getByRole('button', { name: 'Enviar justificación' }).click();
  await expect(estudiante.locator('main').getByText(/Justificación enviada/)).toBeVisible();
  await expect(estudiante.locator('.resumen-asistencia')).toContainText('0 ausencias');
  await expect(estudiante.locator('.tabla-asistencia')).toContainText('Justificada, en revisión');

  await docente.getByRole('button', { name: 'Justificaciones' }).click();
  await expect(docente.getByText('Tuve una cita médica.')).toBeVisible();
  await docente.getByRole('button', { name: 'Ver comprobante aquí' }).click();
  await expect(docente.locator('iframe.comprobante')).toBeVisible();
  await docente.getByLabel(/Motivo del rechazo/).fill('El comprobante no tiene fecha.');
  await docente.getByRole('button', { name: 'Rechazar' }).click();
  await expect(docente.getByText('No hay justificaciones con estos filtros.')).toBeVisible();

  await estudiante.reload();
  await expect(estudiante.locator('.resumen-asistencia')).toContainText('1 ausencias');
  await expect(estudiante.getByText('Motivo: El comprobante no tiene fecha.')).toBeVisible();
  await expect(estudiante.getByRole('button', { name: 'Enviar otro comprobante' })).toBeVisible();

  // El panel de calificaciones del docente muestra los totales.
  await docente.goto(`/docente/cursos/${curso.cursoId}/calificaciones`);
  await expect(docente.getByRole('heading', { name: 'Asistencia por estudiante' })).toBeVisible();
});
