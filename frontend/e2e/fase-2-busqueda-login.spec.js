import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

// Fase 2 de los 52 componentes: buscador global, partículas en el login y herramientas de IA en teléfono.
test.describe('Fase 2: búsqueda, acceso y herramientas @movil', () => {
  let curso;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => { curso = await prepararCurso(`Fase2${testInfo.project.name}`); });

  test('contraseña rechazada: se borra y caen partículas; luego entra', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Correo').fill(curso.estudiante);
    const clave = page.getByLabel('Contraseña', { exact: true });
    await clave.fill('ClaveEquivocada1');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(page.getByText('Correo o contraseña incorrectos.')).toBeVisible();
    await expect(clave).toHaveValue('');
    await expect(clave).toBeFocused();
    await expect(page.getByTestId('particulas')).toHaveCount(1);
    await entrar(page, curso.estudiante);
  });

  test('el buscador global encuentra la lección del curso y la abre', async ({ page }) => {
    await entrar(page, curso.estudiante);
    await page.getByRole('button', { name: /^Buscar \(/ }).click();
    const caja = page.getByRole('combobox', { name: 'Buscar en MENTOR IA' });
    await expect(caja).toBeFocused();
    await caja.fill('equivalentes');
    const opcion = page.getByRole('option', { name: /Fracciones equivalentes/ });
    await expect(opcion).toBeVisible();
    // Se revisa con la lista ya quieta, no a mitad de su entrada animada.
    await expect.poll(() => opcion.evaluate((nodo) => getComputedStyle(nodo).opacity)).toBe('1');
    const revision = await new AxeBuilder({ page }).include('.buscador-global-dock').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(revision.violations).toEqual([]);
    await caja.press('ArrowDown');
    await opcion.click();
    await expect(page).toHaveURL(/\/estudiante\/lecciones\/\d+$/);
    await expect(page.getByRole('heading', { name: 'Fracciones equivalentes' }).first()).toBeVisible();
  });

  test('herramientas de IA: fila de iconos solo en teléfono', async ({ page }, testInfo) => {
    await entrar(page, curso.docente);
    await page.goto('/asistentes');
    const fila = page.getByRole('navigation', { name: 'Herramientas de IA' });
    if (testInfo.project.name !== 'movil') {
      await expect(fila).toBeHidden();
      return;
    }
    await expect(fila).toBeVisible();
    await expect(page.locator('.herramientas-titulo')).toHaveText('Elige uno');
    await fila.getByRole('link', { name: 'Generador de preguntas' }).click();
    await expect(page).toHaveURL(/\/asistentes\/question_generator$/);
    await expect(fila.getByRole('link', { name: 'Generador de preguntas' })).toHaveAttribute('aria-current', 'page');
    await expect(fila.locator('.herramienta-indicador')).toHaveCount(1);
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(ancho).toBeLessThanOrEqual(0);
  });
});
