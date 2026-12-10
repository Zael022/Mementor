import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { entrar, prepararCurso } from './support/datos.mjs';

test('navegación y diseño adaptable para estudiante y docente', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'Se comprueban los tamaños explícitamente en una sesión.');
  test.setTimeout(180000);
  const curso = await prepararCurso('Interfaz');
  const anchos = [320, 360, 390, 430, 768, 1024, 1440, 1920];
  await entrar(page, curso.estudiante);
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: 900 });
    for (const ruta of ['/estudiante/inicio', '/pendientes', `/estudiante/cursos/${curso.cursoId}`]) {
      await page.goto(ruta);
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      if (ruta.includes('/cursos/')) {
        const titulo = page.locator('main h1').first();
        await expect.poll(() => titulo.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }
    }
    const accesos = page.getByRole('navigation', { name: 'Accesos principales' });
    if ([390, 1440].includes(ancho)) await page.screenshot({ path: testInfo.outputPath(`curso-${ancho}.png`) });
    if (ancho <= 800) {
      await expect(accesos).toBeVisible();
      const enlaces = accesos.getByRole('link');
      for (let indice = 0; indice < await enlaces.count(); indice += 1) {
        const caja = await enlaces.nth(indice).boundingBox();
        expect(caja.width).toBeGreaterThanOrEqual(44);
        expect(caja.height).toBeGreaterThanOrEqual(44);
      }
      if (ancho === 320) {
        for (const tema of ['claro', 'oscuro']) {
          await page.evaluate((valor) => document.documentElement.setAttribute('data-tema', valor), tema);
          const revision = await new AxeBuilder({ page }).include('.navegacion-inferior').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
          expect(revision.violations).toEqual([]);
        }
        await page.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      }
    } else await expect(accesos).toBeHidden();
  }
  const reducir = page.getByRole('button', { name: 'Contraer navegación' });
  await reducir.click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();
  await page.getByRole('button', { name: 'Expandir navegación' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await page.context().clearCookies();
  await entrar(page, curso.docente);
  await page.goto(`/docente/cursos/${curso.cursoId}/anuncios`);
  await expect(page.locator('main h1').first()).toBeVisible();
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: 800 });
    if (ancho <= 900) await expect(page.getByRole('navigation', { name: 'Navegación principal', includeHidden: true })).toBeHidden();
    if (ancho === 320) await page.screenshot({ path: testInfo.outputPath('docente-320.png') });
    if (ancho <= 800) await expect(page.getByRole('navigation', { name: 'Accesos principales' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
