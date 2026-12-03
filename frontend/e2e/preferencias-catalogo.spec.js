import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import dotenv from '../../backend/node_modules/dotenv/lib/main.js';
import mysql from '../../backend/node_modules/mysql2/promise.js';
import { fileURLToPath } from 'node:url';
import { CLAVE, entrar, prepararCurso, sesion } from './support/datos.mjs';

dotenv.config({ path: fileURLToPath(new URL('../../backend/.env', import.meta.url)) });

// Emite un enlace solo para una cuenta temporal de la base aislada de navegador.
async function tokenTemporal(email) {
  const database = process.env.E2E_DB_NAME || 'mentor_ai_e2e';
  if (!database.endsWith('_e2e') || !email.endsWith('@e2e.test')) throw new Error('Solo se permite la base y cuenta temporales de E2E.');
  const db = await mysql.createConnection({ host: process.env.TEST_DB_HOST || process.env.DB_HOST || '127.0.0.1', port: Number(process.env.TEST_DB_PORT || process.env.DB_PORT || 3306),
    user: process.env.TEST_DB_USER || process.env.DB_USER, password: process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD, database });
  try {
    const [rows] = await db.execute('SELECT id FROM users WHERE email = ? AND status = ?', [email, 'invited']);
    if (rows.length !== 1) throw new Error('No se encontró la cuenta temporal pendiente.');
    const token = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(token).digest('hex');
    await db.execute('INSERT INTO email_verifications (user_id, token_hash, expires_at, created_at, updated_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR), UTC_TIMESTAMP(), UTC_TIMESTAMP())', [rows[0].id, hash]);
    return token;
  } finally { await db.end(); }
}

test('cuenta confirmada responde preferencias y recibe cursos con explicación @movil', async ({ page }, testInfo) => {
  const base = await prepararCurso(`Preferencias${testInfo.project.name}`);
  const docente = await sesion(base.docente);
  const admin = await sesion(base.admin);
  const title = `Matemática para comenzar ${testInfo.project.name}`;
  const course = await docente.post('/courses', { code: `PREF-${Date.now()}`.slice(0, 30), title });
  await docente.patch(`/courses/${course.id}`, { status: 'published' });
  await admin.put(`/courses/${course.id}/audience`, { audience: 'public' });
  await docente.put(`/courses/${course.id}/listing`, { summary: 'Aprende matemática básica.', description: 'Curso de matemática desde cero.', objectives: 'Entender operaciones básicas.', targetAudience: 'Personas principiantes.', modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, priceAmount: 0, currency: 'CRC' });
  await docente.post(`/courses/${course.id}/listing/submit`);
  await admin.post(`/courses/${course.id}/listing/review`, { decision: 'publish' });

  const email = `intereses.${Date.now()}.${testInfo.project.name}@e2e.test`;
  await page.goto('/registro');
  await page.getByLabel('Nombre para mostrar').fill('Aprendiz E2E');
  await page.getByLabel('Correo', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(CLAVE);
  await page.getByLabel('Repite la contraseña').fill(CLAVE);
  await page.getByLabel('Fecha de nacimiento').fill('1995-05-05');
  await page.getByLabel(/términos y condiciones/).check();
  await page.getByLabel(/política de privacidad/).check();
  await page.waitForTimeout(3200);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  const token = await tokenTemporal(email);
  await page.goto(`/confirmar-cuenta?token=${token}`);
  await page.getByRole('button', { name: 'Confirmar mi cuenta' }).click();
  await expect(page.getByText('Tu cuenta quedó activa.', { exact: false })).toBeVisible();
  await entrar(page, email);
  await expect(page).toHaveURL(/\/aprendiz\/preferencias$/);
  const audit = await new AxeBuilder({ page }).include('.preferencias-catalogo').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(audit.violations.map((item) => item.id)).toEqual([]);
  const next = page.getByRole('button', { name: 'Siguiente' });
  await next.click();
  await page.getByLabel('Ciencias', { exact: true }).focus();
  await page.keyboard.press('Space');
  await next.click(); // intereses
  await next.click(); // meta
  await next.click(); // nivel
  await next.click(); // tiempo
  await next.click(); // horario
  await page.getByLabel('Modalidad').selectOption('virtual');
  await next.click();
  await page.getByLabel('Presupuesto').selectOption('free');
  await next.click();
  await next.click(); // idioma
  await next.click(); // certificado
  await page.getByRole('button', { name: 'Guardar y ver cursos' }).click();
  await expect(page).toHaveURL(/\/aprendiz\/cursos-para-ti$/);
  const card = page.locator('.tarjeta-catalogo').filter({ hasText: title });
  await expect(card.getByText(/interés en ciencias/)).toBeVisible();
  await expect(card.getByText('El curso es gratuito.')).toBeVisible();
});
