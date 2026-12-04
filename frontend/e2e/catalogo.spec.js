import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Parte J2: la administración abre un curso al público, el docente propone la ficha,
// la administración la publica y cualquier persona la ve en el catálogo sin iniciar sesión.
test('publicar un curso en el catálogo público', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const base = await prepararCurso('Catalogo');
  const docenteApi = await sesion(base.docente);
  const titulo = `Fracciones abiertas ${Date.now().toString(36)}`;
  const curso = await docenteApi.post('/courses', { code: `PUB-${Date.now().toString(36)}`, title: titulo });
  const modulo = await docenteApi.post(`/courses/${curso.id}/modules`, { title: 'Fracciones básicas' });
  await docenteApi.post(`/modules/${modulo.id}/topics`, { title: 'Qué es una fracción' });
  await docenteApi.patch(`/courses/${curso.id}`, { status: 'published' });

  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrar(admin, base.admin);
  await admin.goto(`/admin/cursos/${curso.id}/catalogo`);
  await admin.getByRole('button', { name: 'Marcar como curso público' }).click();
  // Los avisos también se anuncian al lector de pantalla: se busca el que se ve en la página.
  await expect(admin.locator('#contenido').getByText('El curso ahora es público.')).toBeVisible();

  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, base.docente);
  await docente.goto(`/docente/cursos/${curso.id}/catalogo`);
  await docente.getByLabel('Resumen (una o dos frases)').fill('Repasa fracciones desde cero con ejemplos cotidianos.');
  await docente.getByLabel('Descripción').fill('Curso abierto para repasar fracciones paso a paso, a tu ritmo.');
  await docente.getByLabel('Objetivos de aprendizaje').fill('Reconocer y comparar fracciones.');
  await docente.getByLabel('Para quién es').fill('Personas adultas que quieren repasar.');
  await docente.getByLabel('Cupo (vacío = sin límite)').fill('25');
  await docente.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(docente.locator('#contenido').getByText('Ficha guardada.')).toBeVisible();
  await docente.getByRole('button', { name: 'Enviar a revisión' }).click();
  await expect(docente.locator('#contenido').getByText('Ficha enviada a revisión.')).toBeVisible();
  const accesibilidad = await new AxeBuilder({ page: docente }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await contextoDocente.close();

  await admin.goto('/admin/catalogo');
  await admin.getByRole('link', { name: titulo }).click();
  await admin.getByRole('button', { name: 'Publicar en el catálogo' }).click();
  await expect(admin.locator('#contenido').getByText('La ficha está publicada en el catálogo.')).toBeVisible();
  await contextoAdmin.close();

  // Sin sesión: el catálogo, la ficha con su temario y la invitación a crear una cuenta.
  const contextoPublico = await browser.newContext();
  const publico = await contextoPublico.newPage();
  await publico.goto('/catalogo');
  await publico.getByLabel('Buscar').fill(titulo);
  await publico.getByRole('button', { name: 'Buscar' }).click();
  await publico.getByRole('link', { name: titulo }).click();
  await expect(publico.getByRole('heading', { name: titulo })).toBeVisible();
  await expect(publico.getByText('Qué es una fracción')).toBeVisible();
  await expect(publico.getByText('25 de 25 cupos libres')).toBeVisible();
  await expect(publico.getByRole('link', { name: 'Crear cuenta personal' })).toBeVisible();
  const accesibilidadPublica = await new AxeBuilder({ page: publico }).include('main').withTags(AXE).analyze();
  expect(accesibilidadPublica.violations.map((item) => item.id)).toEqual([]);
  await contextoPublico.close();
});
