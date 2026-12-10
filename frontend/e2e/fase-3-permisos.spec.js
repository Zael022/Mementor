import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

// Fase 3: permisos por material, comentarios con moderación y bitácora con filtros.
test.describe('Fase 3: permisos por material y bitácora @movil', () => {
  let curso;
  let estudianteId;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    curso = await prepararCurso(`Fase3${testInfo.project.name}`);
    const docente = await sesion(curso.docente);
    await docente.post(`/courses/${curso.cursoId}/materials`, { title: 'Rúbrica del proyecto', url: 'https://ejemplo.test/rubrica' });
    estudianteId = (await sesion(curso.estudiante)).usuario.id;
  });

  test('el dueño vuelve lectora a la estudiante: lee, pero no comenta', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto(`/docente/cursos/${curso.cursoId}/anuncios`);
    await page.getByRole('button', { name: 'Permisos de Rúbrica del proyecto' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Permisos del material' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByLabel('Persona del curso').selectOption(String(estudianteId));
    await dialogo.getByLabel('Rol en este material').selectOption('viewer');
    await dialogo.getByRole('button', { name: 'Guardar permiso' }).click();
    await expect(dialogo.locator('.lista-permisos li')).toHaveCount(1);
    const revision = await new AxeBuilder({ page }).include('.ventana-emergente').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(revision.violations).toEqual([]);
    await dialogo.getByRole('button', { name: 'Cerrar' }).click();

    // Cambio de persona: se cierra la sesión del docente.
    await page.context().clearCookies();
    await entrar(page, curso.estudiante);
    await page.goto(`/estudiante/cursos/${curso.cursoId}?seccion=trabajo&ver=materiales`);
    await expect(page.getByRole('link', { name: 'Rúbrica del proyecto' })).toBeVisible();
    await page.getByRole('button', { name: /Comentarios \(0\) de Rúbrica/ }).click();
    await expect(page.getByText('Puedes leer y descargar este material, pero no comentarlo.')).toBeVisible();
    await expect(page.getByLabel('Tu comentario')).toHaveCount(0);
  });

  test('la dirección ve el cambio en la bitácora filtrada', async ({ page }) => {
    await entrar(page, curso.admin);
    await page.goto('/admin/auditoria');
    await page.getByLabel('Acción').selectOption('material.');
    await expect(page.locator('.linea-tiempo').getByText('cambió un permiso de material').first()).toBeVisible();
    await expect(page.locator('.evento-bitacora .insignia', { hasText: 'Fallido' })).toHaveCount(0);
    const revision = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(revision.violations).toEqual([]);
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(ancho).toBeLessThanOrEqual(0);
  });
});
