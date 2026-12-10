import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

// Parte D: el docente publica un recurso; el estudiante lo encuentra con la búsqueda del curso y lo ve en el calendario.
test.describe('Búsqueda del curso y calendario de publicaciones @movil', () => {
  let curso;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    curso = await prepararCurso(`Busca${testInfo.project.name}`);
    const docente = await sesion(curso.docente);
    await docente.post(`/courses/${curso.cursoId}/materials`, { title: 'Rúbrica del proyecto final', url: 'https://ejemplo.test/rubrica' });
  });

  test('lo encuentra sin tilde, filtrando por fecha, y lo ve en el calendario el día de publicación', async ({ page }) => {
    await entrar(page, curso.estudiante);
    await page.goto(`/estudiante/cursos/${curso.cursoId}`);
    // El atajo «/» enfoca la barra.
    await page.locator('main h1').first().click();
    await page.keyboard.press('/');
    const barra = page.getByLabel('Buscar en el curso');
    await expect(barra).toBeFocused();
    await barra.fill('rubrica');
    await expect(page.locator('.buscador-estado')).toHaveText('1 resultado');
    await page.getByText('Más filtros').click();
    await page.getByRole('button', { name: 'Esta semana' }).click();
    await expect(page).toHaveURL(/bdesde=/);
    const resultado = page.locator('.resultado-busqueda', { hasText: 'Rúbrica del proyecto final' });
    await expect(resultado).toBeVisible();
    await expect(resultado.locator('.resultado-titulo mark')).toHaveText('Rúbrica');
    // axe mide los colores finales: sin puntero encima y con las animaciones de aparición terminadas.
    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations()
      .filter((animacion) => animacion.effect?.getComputedTiming().iterations !== Infinity)
      .map((animacion) => animacion.finished.catch(() => null))));
    const accesibilidad = await new AxeBuilder({ page }).include('.buscador-curso').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);

    // Un rango sin publicaciones deja un estado vacío claro.
    await page.getByLabel('Desde').fill('2020-01-01');
    await page.getByLabel('Hasta').fill('2020-01-31');
    await expect(page.getByText(/No encontramos nada con «rubrica»/)).toBeVisible();

    await page.goto('/calendario');
    const hoy = page.locator('.calendario-dia.hoy');
    await expect(hoy.getByText('Rúbrica del proyecto final')).toBeVisible();
    await expect(hoy.getByText('Publicado · Material')).toBeVisible();
    await page.getByRole('button', { name: 'Mes', exact: true }).click();
    const hoyEnMes = page.locator('.calendario-mes .calendario-dia.hoy');
    const masEventos = hoyEnMes.getByRole('button', { name: /ver los .* eventos del día/ });
    if (await masEventos.isVisible()) {
      await masEventos.click();
      await expect(page.getByRole('dialog').getByText('Rúbrica del proyecto final')).toBeVisible();
    } else {
      await expect(hoyEnMes.getByText('Rúbrica del proyecto final')).toBeVisible();
    }
  });
});
