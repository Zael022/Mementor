import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

// Fase 1 de los 52 componentes: barra doble, indicadores, menú con transformación, historial real y plegado persistente.
test('barra doble con indicadores, submenús, plegado persistente e historial real', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'La barra doble es de escritorio; el teléfono usa el cajón.');
  test.setTimeout(120000);
  const curso = await prepararCurso('Doble');
  await entrar(page, curso.docente);
  await page.goto(`/docente/cursos/${curso.cursoId}/tareas`);
  await expect(page.locator('main h1').first()).toBeVisible();

  // La clase actual se abre sola con su sección marcada; un solo indicador activo.
  const menu = page.getByRole('navigation', { name: 'Navegación principal' });
  const seccion = menu.getByRole('link', { name: 'Tareas', exact: true });
  await expect(seccion).toHaveAttribute('aria-current', 'page');
  await expect(menu.locator('.indicador-activo')).toHaveCount(1);

  // El indicador de puntero sigue al cursor sin quitar el activo y se desvanece al salir.
  await menu.getByRole('link', { name: 'Evaluaciones', exact: true }).hover();
  await expect(menu.getByRole('link', { name: 'Evaluaciones', exact: true }).locator('.indicador-puntero')).toHaveCount(1);
  await expect(menu.locator('.indicador-activo')).toHaveCount(1);
  await page.mouse.move(900, 400);
  await expect.poll(() => menu.locator('.indicador-puntero').evaluate((nodo) => Number(getComputedStyle(nodo).opacity))).toBeLessThan(0.05);

  // Submenú con chevron y estado accesible.
  const chevron = menu.getByRole('button', { name: /Ocultar secciones de/ });
  await chevron.click();
  await expect(menu.getByRole('button', { name: /Mostrar secciones de/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(seccion).toBeHidden();

  // Historial real: atrás vuelve a la página anterior y adelante regresa.
  await menu.getByRole('link', { name: 'Configuración' }).click();
  await expect(page).toHaveURL(/\/configuracion$/);
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page).toHaveURL(new RegExp(`/docente/cursos/${curso.cursoId}/tareas$`));
  await expect(page.getByRole('button', { name: 'Adelante' })).toBeEnabled();
  await page.getByRole('button', { name: 'Adelante' }).click();
  await expect(page).toHaveURL(/\/configuracion$/);

  // Modo compacto: el menú flotante es un solo contenedor que se transforma al pasar de módulo.
  await page.getByRole('button', { name: 'Plegar panel' }).click();
  await expect(menu).toBeHidden();
  const modulos = page.getByRole('navigation', { name: 'Módulos' });
  await modulos.getByRole('button', { name: 'Principal' }).click();
  const panel = page.locator('.menu-animado');
  await expect(panel.getByRole('menuitem', { name: 'Calendario' })).toBeVisible();
  await panel.evaluate((nodo) => { nodo.dataset.marca = 'mismo'; });
  await modulos.getByRole('button', { name: 'Recursos' }).hover();
  await expect(panel.getByRole('menuitem', { name: 'Biblioteca' })).toBeVisible();
  await expect(page.locator('.menu-animado[data-marca="mismo"]')).toHaveCount(1);
  const revision = await new AxeBuilder({ page }).include('.menu-animado').include('.riel-modulos').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(revision.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  // La preferencia sobrevive a la recarga.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Desplegar panel' })).toBeVisible();
  await page.getByRole('button', { name: 'Desplegar panel' }).click();
  await expect(menu).toBeVisible();
});

test('con movimiento reducido el plegado es inmediato', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'Se comprueba en escritorio.');
  const curso = await prepararCurso('Quieto');
  const contexto = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const pagina = await contexto.newPage();
  try {
    await entrar(pagina, curso.estudiante);
    await pagina.goto('/estudiante/inicio');
    const contenido = pagina.locator('main');
    await expect(contenido.locator('h1').first()).toBeVisible();
    await pagina.getByRole('button', { name: 'Contraer navegación' }).click();
    // Sin animación: en el siguiente cuadro el contenido ya ocupa el ancho libre.
    const ancho = await pagina.evaluate(() => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(() => listo(document.querySelector('main').getBoundingClientRect().width)))));
    expect(ancho).toBeGreaterThan(1150);
  } finally {
    await contexto.close();
  }
});
