import { expect, test } from '@playwright/test';
import { prepararCurso, sesion, entrar } from './support/datos.mjs';

const rutas = [
  ['inicio', '/estudiante/inicio'],
  ['clases', '/estudiante/cursos'],
  ['progreso', '/estudiante/progreso'],
  ['plan', '/estudiante/plan'],
  ['actividad', '/estudiante/actividad'],
  ['pendientes', '/pendientes'],
  ['calendario', '/calendario'],
  ['sala', '/foros'],
  ['biblioteca', '/biblioteca'],
];

const configuraciones = [['1', 'claro'], ['1.5', 'claro'], ['1', 'oscuro'], ['1.5', 'oscuro']];

async function apariencia(page, escala, tema) {
  await page.evaluate(([valor, modo]) => {
    document.documentElement.style.removeProperty('font-size');
    document.documentElement.style.setProperty('--escala-texto', valor);
    document.documentElement.dataset.tema = modo;
  }, [escala, tema]);
}

test('recorrido móvil con texto máximo @movil', async ({ page }) => {
  test.setTimeout(150000);
  const curso = await prepararCurso('Pacifico', { claseEnMs: 2 * 60 * 60 * 1000 });
  const docente = await sesion(curso.docente);
  await docente.patch(`/courses/${curso.cursoId}`, { title: 'Matemática y resolución de problemas de geometría' });
  const etapa = process.env.MENTOR_CAPTURAS;
  await page.setViewportSize({ width: 320, height: 800 });
  await entrar(page, curso.estudiante);
  await page.evaluate(() => document.documentElement.style.fontSize = '150%');
  for (const [nombre, ruta] of rutas) {
    await page.goto(ruta);
    await page.evaluate(() => document.documentElement.style.fontSize = '150%');
    await page.locator('main h1').first().waitFor();
    if (nombre === 'calendario') await page.getByRole('button', { name: 'Mes', exact: true }).click();
    await page.waitForLoadState('networkidle');
    if (etapa) await page.screenshot({ path: `capturas/salida/mejoras-moviles/${etapa}/${nombre}.png`, animations: 'disabled' });
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
    if (etapa === 'antes') {
      console.log(nombre, ancho);
      continue;
    }
    expect.soft(ancho, nombre).toBeLessThanOrEqual(320);
    for (const anchoPantalla of [320, 360, 390, 430, 1280]) {
      await page.setViewportSize({ width: anchoPantalla, height: 800 });
      for (const [escala, tema] of configuraciones) {
        await apariencia(page, escala, tema);
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth),
          `${nombre} en ${anchoPantalla} px, tema ${tema}, texto al ${Number(escala) * 100} %`).toBeLessThanOrEqual(anchoPantalla);
      }
    }
    await page.setViewportSize({ width: 320, height: 800 });
    await apariencia(page, '1.5', 'claro');
  }
  const abrir = page.getByRole('button', { name: 'Abrir menú' });
  await abrir.click();
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; document.documentElement.dataset.tema = 'claro'; });
  if (etapa) await page.screenshot({ path: `capturas/salida/mejoras-moviles/${etapa}/menu.png`, animations: 'disabled' });
  if (etapa === 'antes') return;
  const cerrar = page.getByRole('dialog').getByRole('button', { name: 'Cerrar menú' });
  await expect(cerrar).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Configuración' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cerrar).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(abrir).toBeFocused();
  await abrir.click();
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await page.touchscreen.tap(316, 90);
  else await page.mouse.click(316, 90);
  await expect(abrir).toBeFocused();
  await abrir.click();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Biblioteca' }).click();
  await expect(abrir).toBeFocused();
  await abrir.click();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Calendario' }).click();
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('button', { name: 'Mes', exact: true }).click();
  for (const ancho of [320, 360, 390, 430, 1280]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    for (const [escala, tema] of configuraciones) {
      await apariencia(page, escala, tema);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
      if (ancho < 800) {
        const barra = page.getByRole('navigation', { name: 'Accesos principales' });
        await expect(barra.getByRole('link', { name: 'Pendientes' })).toHaveAttribute('href', '/pendientes');
        const inicio = await barra.getByRole('link', { name: 'Inicio', exact: true }).boundingBox();
        expect.soft(Math.abs(inicio.x + inicio.width / 2 - ancho / 2)).toBeLessThan(1);
        const cabe = await barra.getByRole('link').evaluateAll((enlaces) => enlaces.every((enlace) => {
          const texto = enlace.querySelector('span');
          return enlace.clientWidth >= 44 && enlace.clientHeight >= 44 && texto.scrollWidth <= enlace.clientWidth;
        }));
        expect.soft(cabe).toBe(true);
      }
      const distancia = await page.locator('.calendario-mes').evaluate((mes) => {
        if (mes.parentElement.scrollWidth > mes.parentElement.clientWidth) return Infinity;
        mes.parentElement.scrollLeft = mes.parentElement.scrollWidth;
        const encabezados = [...document.querySelectorAll('.calendario-cabecera-mes span')];
        const fechas = [...mes.querySelectorAll('.calendario-dia')];
        const centro = (elemento) => { const caja = elemento.getBoundingClientRect(); return caja.x + caja.width / 2; };
        return Math.max(...fechas.map((fecha, i) => Math.abs(centro(fecha) - centro(encabezados[i % 7]))));
      });
      expect.soft(distancia).toBeLessThan(1);
    }
  }

  await page.setViewportSize({ width: 320, height: 800 });
  await page.context().clearCookies();
  await entrar(page, curso.docente);
  const accesosDocente = page.getByRole('navigation', { name: 'Accesos principales' });
  for (const [nombre, destino] of [['Clases', '/docente/cursos'], ['Por revisar', '/pendientes'], ['Calendario', '/calendario'], ['Mentor IA', '/asistentes']]) {
    await expect(accesosDocente.getByRole('link', { name: nombre })).toHaveAttribute('href', destino);
  }
  await accesosDocente.getByRole('link', { name: 'Por revisar' }).click();
  await expect(page.getByRole('heading', { name: 'Por revisar', exact: true })).toBeVisible();
});
