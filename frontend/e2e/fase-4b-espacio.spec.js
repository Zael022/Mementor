import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, invitarPersona, prepararCurso } from './support/datos.mjs';

// Fase 4b: espacio personal (Pomodoro, metas y apuntes) privado de cada estudiante.
test.describe('Fase 4b: mi espacio @movil', () => {
  let curso;
  let otra;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    curso = await prepararCurso(`Fase4b${testInfo.project.name}`);
    otra = `otra.${testInfo.project.name}.${Date.now().toString(36)}@e2e.test`;
    await invitarPersona(curso, { email: otra, displayName: 'Otra Estudiante', role: 'student' });
  });

  test('bloque de enfoque, meta y apunte privados', async ({ page }) => {
    await entrar(page, curso.estudiante);
    await page.goto('/mi-espacio');
    await expect(page.getByRole('heading', { name: 'Temporizador de enfoque' })).toBeVisible();
    await page.getByLabel('Enfoque', { exact: true }).selectOption('15');
    await page.getByLabel('En qué vas a trabajar (opcional)').fill('Repaso de fracciones');
    await page.getByRole('button', { name: 'Empezar enfoque' }).click();
    await expect(page.getByRole('timer')).toHaveText(/^1[45]:\d\d$/);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.getByRole('button', { name: 'Reanudar' })).toBeVisible();
    await page.getByRole('button', { name: 'Terminar ahora' }).click();
    await expect(page.getByRole('button', { name: 'Empezar enfoque' })).toBeVisible();
    await expect(page.locator('.lista-simple').getByText('Repaso de fracciones')).toBeVisible();

    await page.getByRole('button', { name: 'Nueva meta' }).click();
    await page.getByLabel('Meta', { exact: true }).fill('Completar dos lecciones');
    await page.getByLabel('Qué se mide').selectOption('lessons');
    await page.getByLabel('Objetivo').fill('2');
    await page.getByRole('button', { name: 'Guardar meta' }).click();
    await expect(page.locator('.lista-metas').getByText('Completar dos lecciones')).toBeVisible();

    await page.getByLabel('Título del apunte').fill('Duda privada');
    await page.getByLabel('Texto').fill('¿Por qué el denominador no puede ser cero?');
    await page.getByRole('button', { name: 'Guardar apunte' }).click();
    await expect(page.locator('.lista-apuntes').getByText('Duda privada')).toBeVisible();

    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations()
      .filter((animacion) => animacion.effect?.getComputedTiming().iterations !== Infinity)
      .map((animacion) => animacion.finished.catch(() => null))));
    const revision = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(revision.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    // Otra estudiante del mismo curso no ve nada de lo anterior.
    await page.context().clearCookies();
    await entrar(page, otra);
    await page.goto('/mi-espacio');
    await expect(page.getByRole('heading', { name: 'Apuntes' })).toBeVisible();
    await expect(page.getByText('Duda privada')).toHaveCount(0);
    await expect(page.getByText('Completar dos lecciones')).toHaveCount(0);
  });

  test('el personal no tiene espacio personal', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto('/mi-espacio');
    await expect(page.getByRole('heading', { name: 'Mi espacio' })).toHaveCount(0);
  });
});
