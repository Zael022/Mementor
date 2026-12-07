import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

test.describe('Navegación móvil @movil', () => {
  let curso;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}) => {
    curso = await prepararCurso('MovilSeguro');
    const docente = await sesion(curso.docente);
    const estudiante = await sesion(curso.estudiante);
    const detalle = await docente.get(`/courses/${curso.cursoId}`);
    const evaluacion = await docente.post(`/courses/${curso.cursoId}/assessments`, { title: 'Evaluación móvil', topicId: detalle.modules[0].topics[0].id, maxAttempts: 1 });
    await docente.post(`/assessments/${evaluacion.id}/questions`, { stem: '¿Cuánto es uno más uno?', options: [{ body: 'Dos', isCorrect: true }, { body: 'Tres', isCorrect: false }] });
    await docente.post(`/assessments/${evaluacion.id}/publish`);
    const intento = await estudiante.post(`/assessments/${evaluacion.id}/attempts`);
    await estudiante.post(`/attempts/${intento.attemptId}/submit`, { answers: [] });
  });

  for (const [ancho, alto] of [[360, 800], [390, 844]]) {
    test(`portada, calendario, progreso y pestañas en ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: alto });
      const sinDesborde = async () => {
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      };
      await page.goto('/login');
      await expect(page.getByLabel('Correo')).toBeVisible();
      await sinDesborde();
      await entrar(page, curso.estudiante);
      await page.goto('/calendario');
      await expect(page.getByLabel('Ir a fecha')).not.toHaveValue('');
      await expect(page.locator('.calendario-semana')).toBeVisible();
      const columnas = await page.locator('.calendario-semana').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      expect(columnas).toBe(1);
      await sinDesborde();
      await page.goto('/estudiante/progreso');
      await expect(page.getByRole('heading', { name: 'Mi progreso' })).toBeVisible();
      await expect(page.getByText('Evaluación móvil')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver revisión' })).toBeVisible();
      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((valor) => document.documentElement.setAttribute('data-tema', valor), tema);
        const accesibilidad = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect(accesibilidad.violations).toEqual([]);
      }
      await sinDesborde();
      await page.goto(`/estudiante/cursos/${curso.cursoId}`);
      await expect(page.getByPlaceholder('Buscar en el curso')).toBeVisible();
      if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
        await expect(page.locator('.buscador-entrada kbd')).toBeHidden();
      }
      const barra = page.getByRole('navigation', { name: 'Secciones de la clase' });
      await barra.getByRole('link', { name: 'Quizzes y racha' }).click();
      const activa = barra.getByRole('link', { name: 'Quizzes y racha' });
      await expect(activa).toHaveAttribute('aria-current', 'page');
      await expect.poll(async () => {
        const [n, a] = await Promise.all([barra.boundingBox(), activa.boundingBox()]);
        return Boolean(n && a && a.x >= n.x - 1 && a.x + a.width <= n.x + n.width + 1);
      }).toBe(true);
      await sinDesborde();
      await page.goto('/foros');
      const salas = page.getByRole('navigation', { name: 'Salas' });
      await expect(salas).toBeVisible();
      const ultimaSala = salas.getByRole('link').last();
      await ultimaSala.click();
      await expect(ultimaSala).toHaveAttribute('aria-current', 'page');
      await expect.poll(async () => {
        const [n, a] = await Promise.all([salas.boundingBox(), ultimaSala.boundingBox()]);
        return Boolean(n && a && a.x >= n.x - 1 && a.x + a.width <= n.x + n.width + 1);
      }).toBe(true);
      await sinDesborde();
      await page.goto('/estudiante/inicio');
      await expect(page.locator('main h1').first()).toBeVisible();
      expect(await page.locator('main h1').first().innerText()).not.toMatch(/[@+]/);
      const pausa = page.locator('.pausa-paseante-capa');
      await pausa.waitFor({ state: 'attached' });
      await expect.poll(async () => {
        if (!await pausa.isVisible()) return true;
        return page.evaluate(() => {
          const capa = document.querySelector('.pausa-paseante-capa');
          const mascota = capa?.querySelector('.pausa-paseante')?.getBoundingClientRect();
          if (!mascota) return true;
          return ![...document.querySelectorAll('main h1, main h2, main h3, main p, main label, main a, main button, main input, main select, main textarea')].some((el) => {
            if (!el.getClientRects().length) return false;
            const b = el.getBoundingClientRect();
            return b.bottom > 0 && b.top < innerHeight && mascota.left < b.right && mascota.right > b.left && mascota.top < b.bottom && mascota.bottom > b.top;
          });
        });
      }).toBe(true);
    });
  }

  test('el aviso y la preferencia de Pausa se conservan entre dispositivos', async ({ page, browser }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrar(page, curso.estudiante);
    const aviso = page.getByRole('region', { name: 'Qué registra MENTOR sobre tu estudio' });
    await expect(aviso).toBeVisible();
    const guardado = page.waitForResponse((r) => r.url().includes('/me/preferences') && r.request().method() === 'PATCH');
    await aviso.getByRole('button', { name: 'Entendido' }).click();
    expect((await guardado).ok()).toBe(true);
    await page.goto('/configuracion');
    const preferencia = page.getByLabel('Ocultar a Pausa', { exact: true });
    const ocultar = page.waitForResponse((r) => r.url().includes('/me/preferences') && r.request().method() === 'PATCH');
    await preferencia.check();
    expect((await ocultar).ok()).toBe(true);
    const contexto = await browser.newContext({ baseURL: new URL(page.url()).origin, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      const otro = await contexto.newPage();
      await entrar(otro, curso.estudiante);
      await expect(otro.getByRole('region', { name: 'Qué registra MENTOR sobre tu estudio' })).toHaveCount(0);
      await otro.goto('/configuracion');
      await expect(otro.getByLabel('Ocultar a Pausa', { exact: true })).toBeChecked();
    } finally {
      await contexto.close();
    }
  });

  test('calendario y progreso también se adaptan en tableta, escritorio y zoom', async ({ page }) => {
    await entrar(page, curso.estudiante);
    for (const ancho of [768, 1280]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      for (const ruta of ['/calendario', '/estudiante/progreso']) {
        await page.goto(ruta);
        await expect(page.locator('main h1').first()).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      }
    }
    await page.evaluate(() => { document.body.style.zoom = '2'; });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
