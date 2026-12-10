import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

// Fase 6: historial de reuniones y apuntes privados por clase. La sala de LiveKit nace apagada.
const revisarAccesibilidad = async (page) => {
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.locator('.cargando')).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animacion) => animacion.effect?.getComputedTiming().iterations !== Infinity)
    .map((animacion) => animacion.finished.catch(() => null))));
  const revision = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(revision.violations).toEqual([]);
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ancho).toBeLessThanOrEqual(0);
};

test.describe('Fase 6: reuniones y apuntes @movil', () => {
  let curso;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    curso = await prepararCurso(`R6${testInfo.project.name}`, { claseEnMs: 5 * 60000 });
  });

  test('el estudiante toma apuntes de la clase y quedan solo para él', async ({ page }) => {
    await entrar(page, curso.estudiante);
    await page.goto('/reuniones');
    await expect(page.getByRole('heading', { name: /Clase de repaso/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar a la clase' })).toBeVisible();
    await revisarAccesibilidad(page);
    const desplegable = page.getByRole('button', { name: /Tomar apuntes/ });
    if (await desplegable.getAttribute('aria-expanded') !== 'true') await desplegable.click();
    await page.getByLabel('Mis apuntes de la clase').fill('El denominador nunca puede ser cero.');
    await page.getByRole('button', { name: 'Guardar apunte' }).click();
    await expect(page.getByText(/^Guardado el/)).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('checkbox', { name: 'Solo las que tienen mis apuntes' }).check();
    await expect(page.getByRole('heading', { name: /Clase de repaso/ })).toBeVisible();
    await expect(page.getByText('Con tus apuntes')).toBeVisible();

    // El docente ve la misma clase, pero no el apunte del estudiante.
    await page.context().clearCookies();
    await entrar(page, curso.docente);
    await page.goto('/reuniones');
    await expect(page.getByRole('heading', { name: /Clase de repaso/ })).toBeVisible();
    await expect(page.getByText('0 asistencia(s)')).toBeVisible();
    const delDocente = page.getByRole('button', { name: /Tomar apuntes/ });
    if (await delDocente.getAttribute('aria-expanded') !== 'true') await delDocente.click();
    await expect(page.getByLabel('Mis apuntes de la clase')).toHaveValue('');
    await revisarAccesibilidad(page);
  });

  test('con la sala de MENTOR apagada, el docente solo ve el enlace externo', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto(`/docente/cursos/${curso.cursoId}/clases`);
    await expect(page.getByLabel('Enlace de la reunión (Meet, Zoom, Teams…)')).toBeAttached();
    await expect(page.getByLabel('Dónde será la reunión')).toHaveCount(0);
  });
});
