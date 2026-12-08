import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { CLAVE, entrar, prepararCurso, sesion } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Parte J3: compra de un curso con la pasarela de pruebas (rechazo y luego aprobación), recibo y reembolso.
test('pagar un curso del catálogo, ver el recibo y pedir el reembolso', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const base = await prepararCurso('Pagos');
  const docente = await sesion(base.docente);
  const admin = await sesion(base.admin);
  const marca = Date.now().toString(36);
  const titulo = `Fracciones con acompañamiento ${marca}`;
  const curso = await docente.post('/courses', { code: `PAG-${marca}`, title: titulo });
  await docente.patch(`/courses/${curso.id}`, { status: 'published' });
  await admin.put(`/courses/${curso.id}/audience`, { audience: 'public' });
  await admin.put(`/courses/${curso.id}/listing`, {
    summary: 'Repasa fracciones con práctica guiada y corrección.', description: 'Curso de pago con acompañamiento docente.',
    objectives: 'Operar con fracciones.', targetAudience: 'Personas adultas.', modality: 'virtual', language: 'es', level: 'beginner',
    selfPaced: true, priceAmount: 15000, currency: 'CRC', refundPolicy: 'Reembolso completo en los primeros 7 días.',
  });
  await admin.post(`/courses/${curso.id}/listing/review`, { decision: 'publish' });
  const ficha = (await admin.get(`/courses/${curso.id}/listing`)).listing;
  const correo = `aprendiz.${marca}@e2e.test`;
  execFileSync(process.execPath, ['e2e/support/crear-aprendiz.mjs', correo, CLAVE]);

  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await entrar(page, correo);
  await page.goto(`/catalogo/${ficha.id}`);
  await page.getByRole('button', { name: /^Pagar/ }).click();
  await expect(page.getByText('MODO DE PRUEBAS: no se cobra dinero')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.getByRole('button', { name: /^Pagar/ })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const accesibilidad = await new AxeBuilder({ page }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await page.getByLabel('Tarjeta de prueba').selectOption('4000 0000 0000 0002');
  await page.getByRole('button', { name: /^Pagar/ }).click();
  await expect(page.getByText(/Pago rechazado/).first()).toBeVisible();
  await page.getByRole('link', { name: 'Intentar de nuevo desde el curso' }).click();
  await page.getByRole('button', { name: /^Pagar/ }).click();
  await page.getByLabel('Tarjeta de prueba').selectOption('4242 4242 4242 4242');
  await page.getByRole('button', { name: /^Pagar/ }).click();
  await expect(page.getByText(/Pago aprobado/).first()).toBeVisible();
  await page.getByRole('link', { name: 'Volver a MENTOR' }).click();

  await expect(page.getByRole('heading', { name: titulo }).first()).toBeVisible(); // el intento rechazado y el aprobado
  await page.getByRole('link', { name: 'Ver recibo' }).click();
  await expect(page.getByRole('heading', { name: /^Recibo MEN-/ })).toBeVisible();
  await expect(page.getByText('Este recibo no es una factura electrónica.', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: '← Mis pagos' }).click();
  await page.getByRole('button', { name: 'Pedir reembolso' }).click();
  await page.getByLabel('¿Por qué pides el reembolso?').fill('El horario del curso ya no me sirve.');
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(page.getByText(/Enviamos tu solicitud/)).toBeVisible();
  await contexto.close();

  const contextoAdmin = await browser.newContext();
  const pagina = await contextoAdmin.newPage();
  await entrar(pagina, base.admin);
  await pagina.goto('/admin/ventas');
  await expect(pagina.getByText('El horario del curso ya no me sirve.')).toBeVisible();
  await pagina.getByRole('button', { name: 'Aprobar reembolso' }).click();
  await expect(pagina.getByText(/Reembolso aprobado/)).toBeVisible();
  await contextoAdmin.close();
});
