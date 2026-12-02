import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Parte E: la administración registra una sede con un aula, el docente programa una clase presencial
// y el estudiante ve el lugar, las indicaciones en texto y «Cómo llegar» con solo el destino.
test('clase presencial con sede, aula e indicaciones', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  const curso = await prepararCurso('Sede');
  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrar(admin, curso.admin);
  await admin.goto('/sedes');
  await expect(admin.getByText('Sin sedes físicas')).toBeVisible();
  await admin.getByLabel('Nombre de la sede').fill('Sede Central');
  await admin.getByLabel('Dirección escrita').fill('Del parque 200 m norte, Puntarenas');
  await admin.getByLabel('Latitud').fill('9.9763');
  await admin.getByLabel('Longitud').fill('-84.8384');
  await admin.getByLabel('Indicaciones para llegar (opcional)').fill('Entra por el portón norte.');
  await admin.getByRole('button', { name: 'Crear sede' }).click();
  await expect(admin.getByRole('heading', { name: 'Sede Central' })).toBeVisible();
  await admin.locator('.desplegable-boton', { hasText: 'Agregar aula' }).click();
  await admin.getByLabel('Nombre o número del aula').fill('Aula 204');
  await admin.getByLabel('Piso (opcional)').fill('2');
  await admin.locator('form').filter({ has: admin.getByLabel('Nombre o número del aula') }).getByRole('button', { name: 'Agregar aula' }).click();
  await expect(admin.getByText('Aula 204', { exact: true })).toBeVisible();
  const accesibilidad = await new AxeBuilder({ page: admin }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await contextoAdmin.close();

  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, curso.docente);
  await docente.goto(`/docente/cursos/${curso.cursoId}/clases`);
  await docente.getByLabel('Título').fill('Laboratorio de fracciones');
  const manana = new Date(Date.now() + 86400000);
  const local = new Date(manana.getTime() - manana.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  await docente.getByLabel('Fecha y hora', { exact: true }).fill(local);
  await docente.getByLabel('Modalidad').selectOption('in_person');
  await expect(docente.getByLabel(/Enlace de la reunión/)).toHaveCount(0);
  await docente.getByLabel('Aula').selectOption({ label: 'Aula 204 · Sede Central' });
  await docente.getByRole('button', { name: 'Programar clase', exact: true }).click();
  await expect(docente.getByText('Presencial · Aula 204 · Sede Central')).toBeVisible();
  await contextoDocente.close();

  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto(`/estudiante/cursos/${curso.cursoId}?seccion=clases`);
  await expect(estudiante.getByText('Presencial · Aula 204 · Sede Central').first()).toBeVisible();
  await expect(estudiante.getByRole('button', { name: 'Entrar a la clase' })).toHaveCount(0);
  const ver = estudiante.getByRole('button', { name: 'Ver lugar y cómo llegar' }).first();
  if (await ver.isVisible()) await ver.click();
  await expect(estudiante.getByText('Entra por el portón norte.').first()).toBeVisible();
  const google = estudiante.getByRole('link', { name: 'Cómo llegar con Google Maps' }).first();
  await expect(google).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=9.9763,-84.8384');
  await contextoEstudiante.close();
  // El estudiante no puede crear sedes.
  const api = await sesion(curso.estudiante);
  await expect(api.post('/campuses', { name: 'X', address: 'Calle 1', latitude: 1, longitude: 1 })).rejects.toThrow(/403/);
});
