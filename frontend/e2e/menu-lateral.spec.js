import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

test('el menú no comprime el contenido de docente ni de administración', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'Los tamaños se comprueban explícitamente.');
  test.setTimeout(120000);
  const curso = await prepararCurso('Menu');

  for (const [correo, ruta, enlace] of [
    [curso.docente, '/docente/cursos', 'Página principal'],
    [curso.admin, '/admin/usuarios', 'Usuarios'],
  ]) {
    const contexto = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    try {
      await entrar(pagina, correo);
      await pagina.goto(ruta);
      const contenido = pagina.locator('main');
      const menu = pagina.getByRole('navigation', { name: 'Navegación principal' });
      await expect(contenido.locator('h1').first()).toBeVisible();
      await expect(menu.getByRole('link', { name: enlace, exact: true })).toBeVisible();
      const anchoInicial = (await contenido.boundingBox()).width;
      await pagina.getByRole('button', { name: 'Contraer navegación' }).click();
      await expect(menu).toBeHidden();
      await expect.poll(async () => (await contenido.boundingBox()).width).toBeGreaterThanOrEqual(anchoInicial);
      await expect.poll(async () => (await contenido.boundingBox()).width).toBeGreaterThan(1000);
      await expect(contenido.locator('h1').first()).toBeVisible();
      await pagina.getByRole('button', { name: 'Expandir navegación' }).click();
      await expect(menu.getByRole('link', { name: enlace, exact: true })).toBeVisible();
      await expect.poll(async () => (await contenido.boundingBox()).width).toBeGreaterThan(900);

      await pagina.setViewportSize({ width: 390, height: 800 });
      const anchoMovil = (await contenido.boundingBox()).width;
      await pagina.getByRole('button', { name: 'Abrir menú' }).click();
      await expect(menu.getByRole('link', { name: enlace, exact: true })).toBeVisible();
      await expect.poll(async () => (await contenido.boundingBox()).width).toBe(anchoMovil);
      await expect.poll(() => pagina.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await pagina.getByRole('button', { name: 'Cerrar menú' }).click();
      await expect(menu).toBeHidden();
      await expect(pagina.getByRole('button', { name: 'Abrir menú' })).toBeFocused();
      await pagina.getByRole('button', { name: 'Abrir menú' }).click();
      await pagina.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await pagina.getByRole('button', { name: 'Abrir menú' }).click();
      await pagina.locator('.velo').click({ position: { x: 380, y: 400 } });
      await expect(menu).toBeHidden();
      await expect.poll(async () => (await contenido.boundingBox()).width).toBeGreaterThan(350);
    } finally {
      await contexto.close();
    }
  }
});
