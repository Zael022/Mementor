import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

// Parte B: aviso único al estudiante, «Mi actividad» y el panel del docente con lo mismo.
test('el estudiante ve el aviso una vez y su actividad; el docente ve la misma información', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'Se revisa en escritorio.');
  const curso = await prepararCurso('Dedicacion');
  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  const aviso = estudiante.getByRole('region', { name: 'Qué registra MENTOR sobre tu estudio' });
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Entendido' }).click();
  await expect(aviso).toHaveCount(0);
  await estudiante.reload();
  await expect(estudiante.getByRole('region', { name: 'Qué registra MENTOR sobre tu estudio' })).toHaveCount(0);

  await estudiante.goto('/estudiante/actividad');
  await expect(estudiante.getByRole('heading', { name: 'Qué se mide y para qué' })).toBeVisible();
  const accesibilidad = await new AxeBuilder({ page: estudiante }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);

  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, curso.docente);
  await docente.goto(`/docente/cursos/${curso.cursoId}/dedicacion`);
  await expect(docente.getByText(/no miden el aprendizaje por sí solos/).first()).toBeVisible();
  await docente.locator('table').getByRole('button').first().click();
  await expect(docente.getByRole('heading', { level: 2 }).last()).toBeVisible();
});
