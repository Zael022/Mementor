import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, invitarPersona, prepararCurso } from './support/datos.mjs';

// Fase 4a: soporte, organización e importación, hallazgos y paneles de la plataforma.
const revisarAccesibilidad = async (page) => {
  // Sin puntero encima y con las transiciones terminadas: axe mide los colores finales, no un fotograma intermedio.
  await page.mouse.move(0, 0);
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animacion) => animacion.effect?.getComputedTiming().iterations !== Infinity)
    .map((animacion) => animacion.finished.catch(() => null))));
  const revision = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(revision.violations).toEqual([]);
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ancho).toBeLessThanOrEqual(0);
};

test.describe('Fase 4a: operación y paneles @movil', () => {
  let curso;
  let auditor;
  let sufijo;
  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    sufijo = `${testInfo.project.name}-${Date.now().toString(36)}`.toLowerCase();
    curso = await prepararCurso(`Fase4${testInfo.project.name}`);
    auditor = `auditoria.${sufijo}@e2e.test`;
    await invitarPersona(curso, { email: auditor, displayName: 'Auditoría E2E', role: 'auditor' });
  });

  test('soporte: la estudiante pide ayuda; la dirección responde con una nota interna que ella no ve', async ({ page }) => {
    await entrar(page, curso.estudiante);
    await page.goto('/soporte');
    await page.getByRole('button', { name: 'Nueva solicitud' }).click();
    await page.getByLabel('Tema').selectOption('access');
    await page.getByLabel('Asunto').fill(`No veo mi clase ${sufijo}`);
    await page.getByLabel('Describe lo que pasa').fill('Desde ayer no aparece mi clase de matemática.');
    await page.getByRole('button', { name: 'Enviar solicitud' }).click();
    await expect(page.getByRole('heading', { name: `No veo mi clase ${sufijo}` })).toBeVisible();
    await revisarAccesibilidad(page);

    await page.context().clearCookies();
    await entrar(page, curso.admin);
    await page.goto('/soporte');
    await page.getByRole('link', { name: new RegExp(`No veo mi clase ${sufijo}`) }).click();
    await page.getByLabel(/Nota interna \(no la ve/).check();
    await page.getByLabel('Nota interna', { exact: true }).fill('Revisar su matrícula en el sistema.');
    await page.getByRole('button', { name: 'Guardar nota' }).click();
    await expect(page.getByText('Revisar su matrícula en el sistema.')).toBeVisible();
    await page.getByLabel('Tu respuesta').fill('Ya está resuelto, vuelve a entrar.');
    await page.getByRole('button', { name: 'Responder' }).click();
    await page.getByLabel('Estado', { exact: true }).selectOption('resolved');
    await expect(page.locator('main h1 + p .insignia', { hasText: 'Resuelta' })).toBeVisible();
    await revisarAccesibilidad(page);

    await page.context().clearCookies();
    await entrar(page, curso.estudiante);
    await page.goto('/soporte');
    await page.getByRole('link', { name: new RegExp(`No veo mi clase ${sufijo}`) }).click();
    await expect(page.getByText('Ya está resuelto, vuelve a entrar.')).toBeVisible();
    await expect(page.getByText('Revisar su matrícula en el sistema.')).toHaveCount(0);
  });

  test('organización: periodo, grupo e importación por CSV con revisión previa', async ({ page }) => {
    await entrar(page, curso.admin);
    await page.goto('/admin/organizacion');
    const periodos = page.locator('section', { has: page.getByRole('heading', { name: 'Periodos académicos' }) });
    await periodos.getByLabel('Nombre', { exact: true }).fill(`Periodo ${sufijo}`.slice(0, 40));
    await periodos.getByLabel('Inicio').fill('2027-02-01');
    await periodos.getByLabel('Fin').fill('2027-06-30');
    await page.getByRole('button', { name: 'Crear periodo' }).click();
    await page.getByLabel('Nombre del grupo').fill('Primero A');
    await page.getByRole('button', { name: 'Crear grupo' }).click();
    await expect(page.locator('.lista-grupos').getByText('Primero A')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.goto('/admin/usuarios/importar');
    const csv = `correo,nombre,rol,grupo\nnueva.${sufijo}@e2e.test,Nueva Estudiante,estudiante,Primero A\nmal-correo,X,director,\n`;
    await page.getByLabel('Contenido del CSV').fill(csv);
    await page.getByRole('button', { name: 'Revisar' }).click();
    await expect(page.getByText('Correo no válido.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Importar/ })).toHaveCount(0);
    await page.getByLabel('Contenido del CSV').fill(csv.split('\n').slice(0, 2).join('\n'));
    await page.getByRole('button', { name: 'Revisar' }).click();
    await page.getByRole('button', { name: 'Importar 1 persona' }).click();
    await page.getByRole('dialog', { name: 'Confirmar acción' }).getByRole('button', { name: 'Aceptar' }).click();
    await expect(page.getByRole('heading', { name: '1 cuenta creada' })).toBeVisible();
    await revisarAccesibilidad(page);

    await page.goto('/admin/organizacion');
    await page.getByRole('button', { name: 'Integrantes' }).click();
    await expect(page.getByRole('list', { name: 'Integrantes de Primero A' }).getByText('Nueva Estudiante')).toBeVisible();
  });

  test('hallazgos: la auditoría registra uno y la dirección lo responde', async ({ page }) => {
    await entrar(page, auditor);
    await page.goto('/auditoria/hallazgos');
    await page.getByLabel('Título').fill(`Hallazgo ${sufijo}`);
    await page.getByLabel('Qué se encontró').fill('Se otorgaron permisos de edición sin justificación.');
    await page.getByLabel('Gravedad').selectOption('high');
    await page.getByRole('button', { name: 'Registrar hallazgo' }).click();
    await expect(page.getByRole('heading', { name: `Hallazgo ${sufijo}` })).toBeVisible();
    await revisarAccesibilidad(page);

    await page.context().clearCookies();
    await entrar(page, curso.admin);
    await page.goto('/admin/hallazgos');
    const tarjeta = page.locator('.hallazgo', { hasText: `Hallazgo ${sufijo}` });
    await tarjeta.getByLabel('Respuesta de la dirección').fill('Se revocaron los permisos.');
    await tarjeta.getByLabel('Estado').selectOption('resolved');
    await tarjeta.getByRole('button', { name: 'Guardar respuesta' }).click();
    await expect(page.getByText('Respuesta guardada.')).toBeVisible();
    await expect(tarjeta.locator('.insignia', { hasText: 'Resuelto' })).toBeVisible();

    await page.goto('/informes');
    await expect(page.getByRole('heading', { name: 'Hallazgos de auditoría' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('plataforma: flag con excepción y salud del sistema', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Correo').fill('operador@e2e.test');
    await page.getByLabel('Contraseña', { exact: true }).fill('OperadorE2E2026');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'));

    const clave = `prueba_${sufijo.replace(/[^a-z0-9]/g, '_')}`.slice(0, 50);
    await page.goto('/plataforma/flags');
    await page.getByLabel('Nombre', { exact: true }).fill(clave);
    await page.getByLabel('Para qué sirve').fill('Flag de prueba E2E');
    await page.getByRole('button', { name: 'Guardar flag' }).click();
    const tarjeta = page.locator('.lista-flags > li', { hasText: clave });
    await expect(tarjeta).toBeVisible();
    await tarjeta.getByRole('switch').click();
    await expect(tarjeta.getByText('Activa en general')).toBeVisible();
    await revisarAccesibilidad(page);

    await page.goto('/plataforma/salud');
    await expect(page.getByRole('heading', { name: 'Base de datos' })).toBeVisible();
    await expect(page.locator('.servicio-salud.estado-ok').first()).toBeVisible();
    await revisarAccesibilidad(page);

    await page.goto('/admin/auditoria');
    await page.getByLabel('Acción').selectOption('feature_flag.');
    await expect(page.locator('.linea-tiempo').getByText(/flag/i).first()).toBeVisible();
  });
});
