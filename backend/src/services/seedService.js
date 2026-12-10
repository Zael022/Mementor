import {
  Course, CourseTeacher, Enrollment, Institution, Lesson, Material, MaterialPermission, Module, Topic, User, sequelize,
} from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { demoPassword } from '../utils/demo.js';
import { hashPassword } from '../utils/security.js';
import { acceptPolicies, POLICY_VERSIONS } from './consentService.js';

// Semillas de prueba (componente 22): tres instituciones, todos los roles y casos cruzados de permisos.
// Son datos ficticios marcados con is_demo y solo se crean en bases aisladas: nunca en producción ni en desarrollo.
export const DOMINIO_SEMILLAS = 'semillas.mentorai.test';
const BASE_AISLADA = /_(test|e2e|semillas)$/;
const HOST_GESTIONADO = /supabase|pooler\.|render\.com|rds\.amazonaws/i;

// Rechaza cualquier base que no sea claramente de pruebas.
export function comprobarEntornoAislado({ nodeEnv = process.env.NODE_ENV, database = sequelize.getDatabaseName(), host = sequelize.config.host } = {}) {
  const motivo = (() => {
    if (!['test', 'development'].includes(nodeEnv)) return 'NODE_ENV debe ser test o development.';
    if (!BASE_AISLADA.test(String(database || ''))) return 'La base debe terminar en _test, _e2e o _semillas.';
    if (HOST_GESTIONADO.test(String(host || ''))) return 'La base apunta a un servidor gestionado; las semillas solo corren en bases locales o del CI.';
    return null;
  })();
  if (motivo) throw new AppError(409, 'SEEDS_NOT_ALLOWED', `Semillas bloqueadas: ${motivo}`);
}

// Vacía la base aislada completa (conserva el historial de migraciones y el catálogo de roles).
export async function reiniciarBaseAislada() {
  comprobarEntornoAislado();
  const tablas = (await sequelize.getQueryInterface().showAllTables())
    .map((tabla) => (typeof tabla === 'string' ? tabla : tabla.tableName))
    .filter((tabla) => !['sequelizemeta', 'roles'].includes(tabla.toLowerCase()));
  if (!tablas.length) return;
  if (sequelize.getDialect() === 'postgres') {
    await sequelize.query(`TRUNCATE TABLE ${tablas.map((tabla) => `"${tabla}"`).join(', ')} RESTART IDENTITY CASCADE`);
    return;
  }
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const tabla of tablas) await sequelize.query(`TRUNCATE TABLE \`${tabla}\``);
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
}

const correo = (local) => `${local}@${DOMINIO_SEMILLAS}`;

// Crea las semillas una sola vez; si ya existen, avisa en lugar de duplicarlas.
export async function crearSemillas() {
  comprobarEntornoAislado();
  if (await Institution.findOne({ where: { slug: 'semilla-a' } })) {
    throw new AppError(409, 'SEEDS_EXIST', 'Las semillas ya existen. Usa el reinicio protegido para volver a crearlas.');
  }
  const hash = await hashPassword(demoPassword());
  const cuentas = [];

  await sequelize.transaction(async (transaction) => {
    const persona = async (local, displayName, role, institutionId = null, extra = {}) => {
      const user = await User.create({
        email: correo(local), displayName, role, institutionId, status: 'active', isDemo: true, passwordHash: hash, ...extra,
      }, { transaction });
      await acceptPolicies(user.id, Object.keys(POLICY_VERSIONS), { transaction });
      cuentas.push({ institucion: institutionId ? displayName.split(' · ')[1] : '—', rol: role, correo: user.email });
      return user;
    };

    await persona('plataforma', 'Plataforma · Semillas', 'platform_admin');
    await persona('aprendiz', 'Aprendiz · Semillas', 'learner', null, { emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1990-01-01' });

    for (const letra of ['A', 'B', 'C']) {
      const sufijo = letra.toLowerCase();
      const institucion = await Institution.create({ name: `Semilla ${letra}`, slug: `semilla-${sufijo}`, status: 'active' }, { transaction });
      const nombre = (texto) => `${texto} · Semilla ${letra}`;
      const [, , docente, codocente, est1, est2] = [
        await persona(`admin.${sufijo}`, nombre('Admin'), 'institution_admin', institucion.id),
        await persona(`auditoria.${sufijo}`, nombre('Auditoría'), 'auditor', institucion.id),
        await persona(`docente1.${sufijo}`, nombre('Docente 1'), 'teacher', institucion.id),
        await persona(`docente2.${sufijo}`, nombre('Docente 2'), 'teacher', institucion.id),
        await persona(`estudiante1.${sufijo}`, nombre('Estudiante 1'), 'student', institucion.id),
        await persona(`estudiante2.${sufijo}`, nombre('Estudiante 2'), 'student', institucion.id),
        // Estudiante sin matrícula: comprueba que no ve el curso.
        await persona(`estudiante3.${sufijo}`, nombre('Estudiante 3'), 'student', institucion.id),
      ];
      // La institución C queda sin cursos para revisar los estados vacíos.
      if (letra === 'C') continue;

      // Mismo código de curso en A y B: caso cruzado de aislamiento.
      const curso = await Course.create({ institutionId: institucion.id, code: 'SEM-101', title: `Curso de semillas ${letra}`, status: 'published', createdBy: docente.id }, { transaction });
      await CourseTeacher.bulkCreate([{ courseId: curso.id, userId: docente.id }, { courseId: curso.id, userId: codocente.id }], { transaction });
      await Enrollment.bulkCreate([{ courseId: curso.id, studentId: est1.id }, { courseId: curso.id, studentId: est2.id }], { transaction });
      const modulo = await Module.create({ courseId: curso.id, title: 'Módulo de prueba', position: 1 }, { transaction });
      const tema = await Topic.create({ courseId: curso.id, moduleId: modulo.id, title: 'Tema de prueba', position: 1 }, { transaction });
      const leccion = await Lesson.create({ topicId: tema.id, courseId: curso.id, title: 'Lección publicada', bodyMd: 'Texto ficticio de prueba.', status: 'published', position: 1 }, { transaction });
      await Lesson.create({ topicId: tema.id, courseId: curso.id, title: 'Lección en borrador', bodyMd: 'Aún no publicada.', status: 'draft', position: 2 }, { transaction });

      // Materiales con los tres modos de comentarios y permisos explícitos.
      const material = (title, commentPolicy) => Material.create({
        courseId: curso.id, lessonId: leccion.id, title, kind: 'link', url: `https://ejemplo.test/${sufijo}/${commentPolicy}`, uploadedBy: docente.id, commentPolicy,
      }, { transaction });
      const abierto = await material('Guía abierta', 'course');
      const restringido = await material('Guía restringida', 'restricted');
      await material('Guía cerrada', 'closed');
      await MaterialPermission.bulkCreate([
        { materialId: abierto.id, userId: est2.id, role: 'viewer', grantedBy: docente.id },
        { materialId: restringido.id, userId: est1.id, role: 'commenter', grantedBy: docente.id },
        { materialId: restringido.id, userId: codocente.id, role: 'viewer', grantedBy: docente.id },
      ], { transaction });
    }
  });
  return { cuentas, password: demoPassword() };
}
