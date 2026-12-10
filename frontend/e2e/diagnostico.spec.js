import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Parte J5a: el docente activa el diagnóstico con una pregunta; el estudiante lo hace y recibe su plan sugerido.
test('diagnóstico inicial: el docente lo activa y el estudiante recibe su plan', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const base = await prepararCurso('Diagnostico');

  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, base.docente);
  await docente.goto(`/docente/cursos/${base.cursoId}/diagnostico`);
  await docente.getByRole('button', { name: 'Activar el diagnóstico' }).click();
  await expect(docente.locator('main').getByText('El diagnóstico está activo.')).toBeVisible();
  await docente.getByLabel('Nueva pregunta').fill('¿Qué indica el denominador de una fracción?');
  await docente.getByLabel('Opción 1').fill('En cuántas partes iguales se divide el entero');
  await docente.getByLabel('Opción 2').fill('Cuántas partes se toman');
  await docente.getByRole('button', { name: 'Agregar pregunta' }).click();
  await expect(docente.locator('main').getByText('Pregunta agregada.')).toBeVisible();
  const accesibilidadDocente = await new AxeBuilder({ page: docente }).include('main').withTags(AXE).analyze();
  expect(accesibilidadDocente.violations.map((item) => item.id)).toEqual([]);
  await contextoDocente.close();

  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await entrar(page, base.estudiante);
  await page.goto(`/estudiante/cursos/${base.cursoId}`);
  await expect(page.getByRole('heading', { name: 'Diagnóstico inicial (5 a 10 minutos)' })).toBeVisible();
  await page.getByRole('region', { name: 'Diagnóstico inicial (5 a 10 minutos)' }).getByRole('link', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByLabel('En cuántas partes iguales se divide el entero').check();
  await page.getByLabel('Horas por semana que puedes dedicar').fill('4');
  await page.getByLabel('Ejemplos').check();
  const accesibilidad = await new AxeBuilder({ page }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await page.getByRole('button', { name: 'Ver mi plan sugerido' }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan sugerido' })).toBeVisible();
  await expect(page.getByText(/Dedica 4 h por semana/)).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi plan de estudio con esto' }).click();
  await expect(page.getByText(/Creamos tu plan de estudio/)).toBeVisible();
  await contexto.close();
});
