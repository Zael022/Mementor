import { expect, test } from '@playwright/test';
import { entrar, prepararCurso, sesion } from './support/datos.mjs';

// Parte H: el estudiante cambia de pestaña dos veces (advertencia y penalización), a la tercera se finaliza;
// el docente anula la penalización y la nota final se actualiza.
async function cambiarDePestana(pagina) {
  await pagina.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pagina.waitForTimeout(3600);
  await pagina.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

test('advertencia, penalización, finalización y anulación por el docente', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio', 'El flujo completo se prueba en escritorio.');
  test.setTimeout(90000);
  const curso = await prepararCurso('Salidas');
  const docenteApi = await sesion(curso.docente);
  const modulo = await docenteApi.post(`/courses/${curso.cursoId}/modules`, { title: 'Evaluación' });
  const tema = await docenteApi.post(`/modules/${modulo.id}/topics`, { title: 'Repaso' });
  const evaluacion = await docenteApi.post(`/courses/${curso.cursoId}/assessments`, { title: 'Examen con control', topicId: tema.id, maxAttempts: 1 });
  await docenteApi.post(`/assessments/${evaluacion.id}/questions`, { stem: '¿Cuánto es 1/2 + 1/2?', points: 1, options: [{ body: '1', isCorrect: true }, { body: '2', isCorrect: false }] });
  await docenteApi.post(`/assessments/${evaluacion.id}/questions`, { stem: '¿Cuánto es 2/4 simplificado?', points: 1, options: [{ body: '1/2', isCorrect: true }, { body: '1/4', isCorrect: false }] });
  await docenteApi.post(`/assessments/${evaluacion.id}/publish`);

  // El docente configura el control desde la interfaz (antes de que alguien empiece).
  const contextoDocente = await browser.newContext();
  const docente = await contextoDocente.newPage();
  await entrar(docente, curso.docente);
  await docente.goto(`/docente/cursos/${curso.cursoId}/evaluaciones`);
  await docente.getByRole('button', { name: 'Control de salida de pestaña' }).click();
  await docente.getByLabel('Modo').selectOption('penalize_finish');
  await docente.getByLabel('Escala').selectOption('media');
  await docente.getByRole('button', { name: 'Guardar control de salidas' }).click();
  await expect(docente.getByText('Control de salidas guardado.')).toBeVisible();

  const contextoEstudiante = await browser.newContext();
  const estudiante = await contextoEstudiante.newPage();
  await entrar(estudiante, curso.estudiante);
  await estudiante.goto(`/estudiante/evaluaciones/${evaluacion.id}`);
  await expect(estudiante.getByText(/se descuenta el 5 %/)).toBeVisible();
  await estudiante.getByLabel('Leí y acepto las reglas de este examen').check();
  await estudiante.getByRole('button', { name: 'Comenzar intento' }).click();
  await expect(estudiante.getByText('Salidas: 0 de 4')).toBeVisible();
  await estudiante.getByLabel('1', { exact: true }).check();
  await estudiante.waitForTimeout(1800); // se guarda la respuesta en el servidor

  await cambiarDePestana(estudiante);
  await expect(estudiante.getByRole('alertdialog', { name: 'Advertencia' })).toBeVisible();
  await estudiante.getByRole('button', { name: 'Entendido, seguir con el examen' }).click();
  await cambiarDePestana(estudiante);
  await expect(estudiante.getByRole('alertdialog')).toContainText('se descuenta el 5 %');
  await estudiante.getByRole('button', { name: 'Entendido, seguir con el examen' }).click();
  await expect(estudiante.getByText(/Salidas: 2 de 4 · penalización: −5 %/)).toBeVisible();
  await cambiarDePestana(estudiante);
  await estudiante.getByRole('button', { name: 'Entendido, seguir con el examen' }).click();
  await cambiarDePestana(estudiante);
  await estudiante.waitForURL(/\/estudiante\/resultados\//);
  await expect(estudiante.getByText(/se finalizó por salidas de pestaña/)).toBeVisible();
  await expect(estudiante.getByText(/Penalización: −15 % de tu nota · nota final 42.5 %/)).toBeVisible();

  await docente.reload();
  await docente.getByRole('button', { name: 'Revisar salidas de pestaña' }).click();
  await expect(docente.getByText(/Finalizado por salidas de pestaña/)).toBeVisible();
  await docente.getByRole('button', { name: 'Anular penalización' }).first().click();
  await docente.getByLabel('Motivo').fill('Lo conversamos y fue un accidente.');
  await docente.getByRole('button', { name: 'Anular', exact: true }).click();
  await expect(docente.getByText(/penalización −10 % · nota final 45 %/)).toBeVisible();
  await contextoEstudiante.close();
  await contextoDocente.close();
});
