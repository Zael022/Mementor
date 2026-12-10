import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { CLAVE, entrar, prepararCurso, sesion } from './support/datos.mjs';

// Fase 5b: examen con IA y revisión obligatoria, plan de clase → lección, rúbrica aprobada y proyecto del aprendiz.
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

test.describe('Fase 5b: herramientas docentes con IA @movil', () => {
  let curso;
  let tareaId;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    curso = await prepararCurso(`D5b${testInfo.project.name}`);
    const docente = await sesion(curso.docente);
    const tarea = await docente.post(`/courses/${curso.cursoId}/assignments`, {
      title: 'Explica las fracciones equivalentes', instructions: 'Explica con tus palabras qué son las fracciones equivalentes y da dos ejemplos.', maxPoints: 20,
    });
    await docente.patch(`/assignments/${tarea.id}`, { status: 'published' });
    tareaId = tarea.id;
  });

  test('examen con IA: queda en borrador y no se publica sin confirmar la revisión', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto(`/docente/cursos/${curso.cursoId}/evaluaciones`);
    await page.getByRole('button', { name: 'Generar examen con IA' }).click();
    await page.getByLabel('Tema del examen').selectOption({ label: 'Fracciones' });
    await page.getByLabel('Enfoque').fill('fracciones equivalentes y comparación');
    await page.getByLabel('Cantidad de preguntas').fill('5');
    await page.getByRole('button', { name: 'Generar examen en borrador' }).click();
    const revision = page.getByRole('region', { name: 'Revisión del examen propuesto por la IA' });
    await expect(revision).toBeVisible();
    await expect(page.getByText(/Fuente del curso:/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publicar evaluación' })).toBeDisabled();
    await revisarAccesibilidad(page);
    await revision.getByRole('checkbox', { name: /Revisé cada pregunta/ }).check();
    await revision.getByRole('button', { name: 'Confirmar revisión' }).click();
    await expect(page.getByText('Propuesto por IA · revisión confirmada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publicar evaluación' })).toBeEnabled();
  });

  test('plan de clase con IA → se ajusta → crea una lección en borrador', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto(`/docente/cursos/${curso.cursoId}/planificacion`);
    await revisarAccesibilidad(page);
    await page.getByLabel('Clase', { exact: true }).fill('Fracciones equivalentes');
    await page.getByLabel('Tema (opcional)').selectOption({ label: 'Fracciones' });
    await page.getByLabel('Duración (minutos)').fill('45');
    await page.getByRole('button', { name: 'Proponer plan con IA' }).click();
    await page.waitForURL(/\/docente\/planes\/\d+/);
    await expect(page.getByText('Los tiempos suman 45 de 45 minutos.')).toBeVisible();
    // M9 no existe en el curso: el servidor lo descarta y solo quedan recursos reales.
    await expect(page.getByRole('region', { name: 'Recursos del curso' }).getByRole('listitem')).toHaveCount(1);
    await revisarAccesibilidad(page);
    await page.getByLabel('Minutos del momento 1').fill('15');
    await expect(page.getByRole('button', { name: 'Guardar plan' })).toBeDisabled();
    await page.getByLabel('Minutos del momento 2').fill('20');
    await page.getByRole('button', { name: 'Guardar plan' }).click();
    await expect(page.getByRole('button', { name: 'Crear lección en borrador' })).toBeEnabled();
    await page.getByRole('button', { name: 'Crear lección en borrador' }).click();
    await page.waitForURL(/\/docente\/lecciones\/\d+/);
    await expect(page.locator('main h1').first()).toContainText('Fracciones equivalentes');
  });

  test('rúbrica con IA: se ajusta al puntaje, se aprueba y la ve el estudiante', async ({ page }) => {
    await entrar(page, curso.docente);
    await page.goto(`/docente/cursos/${curso.cursoId}/tareas`);
    const desplegable = page.getByRole('button', { name: /Rúbrica$/ });
    if (await desplegable.getAttribute('aria-expanded') !== 'true') await desplegable.click();
    await page.getByRole('button', { name: 'Proponer rúbrica con IA' }).click();
    // La IA propuso 10 puntos; el servidor la escala a los 20 de la tarea.
    await expect(page.getByText('Suma de los máximos: 20 de 20 puntos.')).toBeVisible();
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: 'Guardar rúbrica' }).click();
    await expect(page.getByText('Rúbrica en borrador: nadie más la ve hasta que la apruebes.')).toBeVisible();
    await page.getByRole('button', { name: 'Aprobar rúbrica' }).click();
    await expect(page.getByText('Rúbrica aprobada: la ven quienes cursan.')).toBeVisible();

    await page.context().clearCookies();
    await entrar(page, curso.estudiante);
    await page.goto(`/estudiante/tareas/${tareaId}`);
    await expect(page.getByRole('table', { name: 'Rúbrica · 20 puntos' })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: /Explicación del concepto/ })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test.describe('Fase 5b: proyectos del aprendiz @movil', () => {
  let correo;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    correo = `aprendiz5b.${testInfo.project.name}.${Date.now().toString(36)}@e2e.test`;
    execFileSync(process.execPath, ['e2e/support/crear-aprendiz.mjs', correo, CLAVE]);
  });

  test('la IA propone un proyecto con hitos y se avanza marcándolos', async ({ page }) => {
    await entrar(page, correo);
    await page.goto('/aprendiz/aprendizaje');
    const dialogo = page.getByRole('dialog');
    if (await dialogo.isVisible().catch(() => false)) await dialogo.getByRole('button', { name: 'Saltar recorrido' }).click();
    await page.getByLabel('Tema del proyecto').fill('Hojas de cálculo');
    await page.getByRole('button', { name: 'Proponer proyecto' }).click();
    await page.waitForURL(/\/aprendiz\/proyectos\/\d+/);
    await expect(page.getByRole('heading', { level: 1, name: 'Presupuesto personal en una hoja de cálculo' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Avance del proyecto' })).toHaveAttribute('aria-valuenow', '0');
    await revisarAccesibilidad(page);
    // El casillero refleja lo guardado: cambia cuando responde el servidor.
    await page.getByRole('checkbox', { name: /Diseñar las columnas/ }).click();
    await expect(page.getByRole('checkbox', { name: /Diseñar las columnas/ })).toBeChecked();
    await expect(page.getByRole('progressbar', { name: 'Avance del proyecto' })).toHaveAttribute('aria-valuenow', '33');
    await page.getByRole('button', { name: 'Editar' }).click();
    await revisarAccesibilidad(page);
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });
});
