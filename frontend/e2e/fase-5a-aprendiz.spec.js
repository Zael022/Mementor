import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { CLAVE, entrar } from './support/datos.mjs';

// Fase 5a: recorrido de bienvenida con pausa, diagnóstico adaptativo, ruta editable y tarjetas con repaso.
const revisarAccesibilidad = async (page) => {
  // Se revisa la página ya cargada: un indicador «Cargando…» a medio aparecer da un contraste intermedio.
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

test.describe('Fase 5a: aprendiz independiente @movil', () => {
  let correo;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    correo = `aprendiz5a.${testInfo.project.name}.${Date.now().toString(36)}@e2e.test`;
    execFileSync(process.execPath, ['e2e/support/crear-aprendiz.mjs', correo, CLAVE]);
  });

  test('recorrido: arranca solo en una cuenta nueva, se pausa y se puede retomar después', async ({ page }) => {
    await entrar(page, correo);
    await page.goto('/aprendiz/inicio');
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Pausar' })).toBeVisible();
    await dialogo.getByRole('button', { name: 'Siguiente' }).click();
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    // La pausa queda en el servidor: al volver no se abre solo, pero se ofrece retomarlo.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Retomar el recorrido' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: 'Retomar el recorrido' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Saltar recorrido' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('diagnóstico adaptativo → resultado por habilidad → ruta editable', async ({ page }) => {
    await entrar(page, correo);
    await page.goto('/aprendiz/aprendizaje');
    await revisarAccesibilidad(page);
    await page.getByLabel('Tema del diagnóstico').fill('Programación básica');
    await page.getByRole('button', { name: 'Empezar el diagnóstico' }).click();
    await page.waitForURL(/\/aprendiz\/diagnosticos\/\d+/);
    await expect(page.getByRole('progressbar', { name: 'Avance del diagnóstico' })).toBeVisible();
    await revisarAccesibilidad(page);

    // La primera respuesta es «No lo sé»; luego se acierta. La clave nunca viaja antes de responder.
    await page.getByRole('button', { name: 'No lo sé' }).click();
    await expect(page.getByText('Respuesta esperada:')).toBeVisible();
    await page.getByRole('button', { name: 'Siguiente pregunta' }).click();
    for (let vuelta = 0; vuelta < 7; vuelta += 1) {
      await page.getByRole('radio', { name: 'La correcta' }).check();
      await page.getByRole('button', { name: 'Responder' }).click();
      const seguir = page.getByRole('button', { name: /Siguiente pregunta|Ver mi resultado/ });
      await expect(seguir).toBeVisible();
      await seguir.click();
    }
    await expect(page.getByRole('button', { name: 'Proponer mi ruta con este resultado' })).toBeVisible();
    await revisarAccesibilidad(page);

    await page.getByRole('button', { name: 'Proponer mi ruta con este resultado' }).click();
    await page.waitForURL(/\/aprendiz\/rutas\/\d+/);
    await expect(page.getByRole('heading', { name: 'Ruta para empezar con el tema' })).toBeVisible();
    await expect(page.getByText('Sugerido por IA').first()).toBeVisible();
    await page.getByRole('button', { name: /Marcar como hecho\s*: Repasar los conceptos básicos/ }).click();
    await expect(page.getByRole('progressbar', { name: 'Avance de la ruta' })).toHaveAttribute('aria-valuenow', '33');
    await page.getByRole('button', { name: 'Agregar un paso propio' }).click();
    await revisarAccesibilidad(page);
  });

  test('tarjetas: la IA propone desde un texto, se eligen y se repasan', async ({ page }) => {
    await entrar(page, correo);
    await page.goto('/tarjetas');
    await page.getByLabel('Nombre del mazo nuevo').fill('Biología');
    await page.getByRole('button', { name: 'Crear mazo' }).click();
    await page.getByText('Crear tarjetas con IA').click();
    await page.getByLabel('Desde').selectOption('text');
    await page.getByLabel('Texto', { exact: true }).fill('La fotosíntesis transforma la luz en energía química. En las plantas, la fotosíntesis ocurre en los cloroplastos de las hojas.');
    await page.getByRole('button', { name: 'Proponer tarjetas' }).click();
    await expect(page.getByText('Propuestas (2 de 2 elegidas)')).toBeVisible();
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: 'Guardar las elegidas' }).click();
    await expect(page.getByRole('button', { name: 'Repasar este mazo (2)' })).toBeVisible();
    await page.getByRole('button', { name: 'Repasar este mazo (2)' }).click();
    await page.getByRole('button', { name: 'Mostrar la respuesta' }).click();
    await page.getByRole('button', { name: /^Bien/ }).click();
    await page.getByRole('button', { name: 'Mostrar la respuesta' }).click();
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: /^Fácil/ }).click();
    await expect(page.getByRole('heading', { name: '¡Repaso terminado!' })).toBeVisible();
  });
});
