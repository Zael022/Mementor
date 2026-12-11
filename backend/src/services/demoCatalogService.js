import { CatalogListing, Course, Institution, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { addDays, dayKey } from '../utils/clock.js';
import { demoEnabled } from '../utils/demo.js';
import * as catalogService from './catalogService.js';
import * as contentService from './contentService.js';
import * as courseService from './courseService.js';
import { DEMO_CATALOG_COURSES } from './demoCatalogContent.js';
import { DEMO_ACCOUNTS, DEMO_INSTITUTION } from './demoService.js';

// Cursos públicos de prueba en el catálogo (ADR 0011 y 0018), solo con DEMO_MODE encendido.
// Se arman con los mismos pasos que la interfaz: el docente crea el curso, la administración lo vuelve público
// y publica la ficha. Así se pueden probar la vista del catálogo, la matrícula gratis y el pago simulado.

async function cargarPersonas(institution) {
  const porRol = (role) => User.findOne({ where: { email: DEMO_ACCOUNTS.find((cuenta) => cuenta.role === role).email, isDemo: true } });
  const personas = { docente: await porRol('teacher'), admin: await porRol('institution_admin'), aprendiz: await porRol('learner') };
  if (Object.values(personas).some((persona) => !persona) || personas.docente.institutionId !== institution.id) {
    throw new AppError(409, 'DEMO_ACCOUNTS_MISSING', 'Faltan cuentas de prueba: corre primero ensureDemoAccounts().');
  }
  return personas;
}

// Fechas relativas a hoy para que el curso con fechas siempre empiece en el futuro.
function fichaConFechas({ startInDays, endInDays, ...ficha }) {
  if (ficha.selfPaced) return ficha;
  return { ...ficha, startDate: addDays(dayKey(), startInDays), endDate: addDays(dayKey(), endInDays) };
}

async function construirCurso({ docente, admin, aprendiz }, datos) {
  const curso = await courseService.createCourse(docente, datos.course);
  let primeraLeccion = null;
  for (const modulo of datos.modules) {
    const creado = await contentService.createModule(docente, curso.id, { title: modulo.title });
    for (const tema of modulo.topics) {
      const nuevo = await contentService.createTopic(docente, creado.id, { title: tema.title, learningObjective: tema.learningObjective });
      for (const leccion of tema.lessons) {
        const hecha = await contentService.createLesson(docente, nuevo.id, leccion);
        await contentService.updateLesson(docente, hecha.id, { status: 'published' });
        primeraLeccion ??= hecha.id;
      }
    }
  }
  await courseService.updateCourse(docente, curso.id, { status: 'published' });
  await catalogService.setAudience(admin, curso.id, 'public');
  const ficha = await catalogService.saveListing(admin, curso.id, fichaConFechas(datos.listing));
  await catalogService.reviewListing(admin, curso.id, { decision: 'publish' });
  if (datos.learnerEnrolled) {
    await catalogService.enroll(aprendiz, ficha.id);
    await contentService.completeLesson(aprendiz, primeraLeccion);
  }
  return curso.id;
}

// Crea los cursos públicos que falten. Con «reiniciar», archiva los anteriores (sin borrar pagos ni historial).
export async function ensureDemoCatalog({ reiniciar = false } = {}) {
  if (!demoEnabled()) throw new AppError(409, 'DEMO_DISABLED', 'Enciende DEMO_MODE=on para crear el catálogo de prueba.');
  const institution = await Institution.findOne({ where: { slug: DEMO_INSTITUTION.slug } });
  if (!institution) throw new AppError(409, 'DEMO_ACCOUNTS_MISSING', 'Faltan las cuentas de prueba.');
  const personas = await cargarPersonas(institution);
  const creados = [];
  for (const datos of DEMO_CATALOG_COURSES) {
    const actual = await Course.findOne({ where: { institutionId: institution.id, code: datos.course.code } });
    if (actual) {
      // La ficha publicada es el último paso: si existe, el curso quedó completo.
      const completo = await CatalogListing.count({ where: { courseId: actual.id, status: 'published' } });
      if (completo && !reiniciar) continue;
      await actual.update({ status: 'archived', code: `${datos.course.code}-${Date.now().toString(36)}`.slice(0, 40) });
    }
    creados.push(await construirCurso(personas, datos));
  }
  return { created: creados.length, courseIds: creados };
}
