import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { entrar, prepararCurso } from './support/datos.mjs';

const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// PDF mínimo válido de 2 páginas (con su tabla xref calculada).
function pdfDePrueba() {
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 7 0 R /Resources << /Font << /F1 6 0 R >> >> >>',
    null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', null,
  ];
  const flujo = (texto) => `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`;
  objetos[4] = flujo('BT /F1 18 Tf 40 200 Td (Capitulo uno) Tj ET');
  objetos[6] = flujo('BT /F1 18 Tf 40 200 Td (Capitulo dos) Tj ET');
  let pdf = '%PDF-1.4\n';
  const posiciones = [];
  objetos.forEach((objeto, indice) => { posiciones.push(pdf.length); pdf += `${indice + 1} 0 obj\n${objeto}\nendobj\n`; });
  const inicioXref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((pos) => `${String(pos).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// Parte G: la administración publica un libro con licencia; el estudiante lo lee, lo guarda
// y lo abre con la red desactivada desde «Mis libros descargados».
test('biblioteca: publicar, leer, guardar y leer sin conexión', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  test.setTimeout(90000);
  const curso = await prepararCurso('Biblio');
  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrar(admin, curso.admin);
  await admin.goto('/biblioteca');
  await expect(admin.getByText('La biblioteca está vacía')).toBeVisible();
  await admin.locator('.desplegable-boton', { hasText: 'Subir libro' }).click();
  await admin.getByLabel(/Archivo del libro/).setInputFiles({ name: 'cuentos.pdf', mimeType: 'application/pdf', buffer: pdfDePrueba() });
  await admin.getByLabel('Título', { exact: true }).fill('Cuentos de prueba');
  await admin.getByLabel('Autoría', { exact: true }).fill('Autora de prueba');
  await admin.getByLabel('Materia (opcional)').fill('Literatura');
  await admin.locator('form', { has: admin.getByLabel(/Archivo del libro/) }).getByLabel('Licencia', { exact: true }).selectOption('public_domain');
  await admin.getByLabel(/^Fuente/).fill('Repositorio abierto de prueba');
  await admin.getByRole('button', { name: 'Publicar libro' }).click();
  await expect(admin.getByText('Libro publicado.')).toBeVisible();
  await contextoAdmin.close();

  const contexto = await browser.newContext();
  const estudiante = await contexto.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto('/biblioteca');
  await expect(estudiante.getByRole('heading', { name: 'Cuentos de prueba' })).toBeVisible();
  const accesibilidad = await new AxeBuilder({ page: estudiante }).include('main').withTags(AXE).analyze();
  expect(accesibilidad.violations.map((item) => item.id)).toEqual([]);
  await estudiante.getByRole('button', { name: 'Guardar para leer sin conexión' }).click();
  await expect(estudiante.locator('.libro .texto-exito', { hasText: 'Disponible sin conexión' })).toBeVisible();

  // Leer en línea (carga el lector) y avanzar con el teclado.
  await estudiante.getByRole('link', { name: 'Leer', exact: true }).click();
  await expect(estudiante.getByText('Página 1 de 2')).toBeVisible();
  await estudiante.getByLabel(/Página 1 del libro/).press('ArrowRight');
  await expect(estudiante.getByText('Página 2 de 2')).toBeVisible();
  await estudiante.getByRole('link', { name: '← Volver a la biblioteca' }).click();

  // Sin red: el lector abre la copia del dispositivo. (En el servidor de desarrollo no hay service worker,
  // así que la página se abre antes de cortar la red; en producción la estructura de la app queda en caché.)
  await estudiante.getByRole('link', { name: 'Mis libros descargados' }).click();
  await expect(estudiante.getByRole('heading', { name: 'Mis libros descargados' })).toBeVisible();
  await contexto.setOffline(true);
  await expect(estudiante.getByText(/Sin conexión/).first()).toBeVisible();
  await estudiante.getByRole('link', { name: 'Leer', exact: true }).click();
  await expect(estudiante.getByText(/Página 2 de 2/)).toBeVisible();
  await contexto.setOffline(false);
  await estudiante.goto('/biblioteca/descargados');
  await estudiante.getByRole('button', { name: 'Borrar del dispositivo' }).click();
  await estudiante.getByRole('dialog', { name: 'Confirmar acción' }).getByRole('button', { name: 'Aceptar' }).click();
  await expect(estudiante.getByText('No hay libros descargados')).toBeVisible();
  await contexto.close();
});
