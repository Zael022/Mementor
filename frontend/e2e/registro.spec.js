import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const hace = (anios) => { const fecha = new Date(); fecha.setFullYear(fecha.getFullYear() - anios); fecha.setDate(fecha.getDate() - 2); return fecha.toISOString().slice(0, 10); };

// Parte J1: cuenta personal desde el inicio de sesión. Sin confirmar el correo no se puede entrar.
test('crear una cuenta personal y quedar pendiente de confirmación', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Crea una cuenta personal' }).click();
  await expect(page.getByRole('heading', { name: 'Crear cuenta personal' })).toBeVisible();
  const accesibilidad = await new AxeBuilder({ page }).include('form').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);

  const correo = `aprendiz.${Date.now()}@e2e.test`;
  await page.getByLabel('Nombre para mostrar').fill('Aprendiz E2E');
  await page.getByLabel('Correo', { exact: true }).fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill('Clave-Segura-2026');
  await page.getByLabel('Repite la contraseña').fill('Clave-Segura-2026');
  await page.getByLabel('Fecha de nacimiento').fill(hace(11));
  await expect(page.getByText(/mayores de 13 años/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
  await page.getByLabel('Fecha de nacimiento').fill(hace(16));
  await page.getByLabel('Correo de tu persona responsable').fill('familia@e2e.test');
  await page.getByLabel(/términos y condiciones/).check();
  await page.getByLabel(/política de privacidad/).check();
  await page.waitForTimeout(3200); // el servidor ignora envíos más rápidos que una persona
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await expect(page.getByText(/autorización para matricularte/).first()).toBeVisible();

  await page.getByRole('link', { name: 'Volver a iniciar sesión' }).click();
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill('Clave-Segura-2026');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.locator('[role="alert"]').first()).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('enlaces de confirmación y autorización inválidos', async ({ page }) => {
  await page.goto('/confirmar-cuenta?token=' + 'a'.repeat(64));
  await page.getByRole('button', { name: 'Confirmar mi cuenta' }).click();
  await expect(page.locator('[role="alert"]').first()).toBeVisible();
  await page.goto('/autorizar-responsable');
  await expect(page.getByText('El enlace no incluye un token.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Autorizar la cuenta' })).toBeDisabled();
});
