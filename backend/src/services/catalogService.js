import { Op, fn, col } from 'sequelize';
import {
  Campus, CatalogListing, Course, Enrollment, Institution, Module, Topic, User, sequelize,
} from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { pageMeta } from '../utils/http.js';
import { likeOp } from '../utils/sql.js';
import { getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { exigirCuentaHabilitada } from './publicAccountService.js';

// Catálogo público (Parte J2, ADR 0018).
// El docente propone la ficha, la administración la publica y la plataforma puede ocultarla con motivo.
// La página pública muestra el temario (solo títulos), nunca el contenido de las lecciones.

const POR_PAGINA = 12;
const CAMPOS_FICHA = ['summary', 'description', 'objectives', 'targetAudience', 'requirements', 'modality', 'campusId', 'language', 'level',
  'selfPaced', 'startDate', 'endDate', 'durationHours', 'capacity', 'priceAmount', 'currency', 'refundPolicy'];

const precio = (ficha) => Number(ficha.priceAmount);

// Ficha completa para quien la edita o la revisa.
const fichaDto = (ficha) => ({
  id: ficha.id, courseId: ficha.courseId, status: ficha.status,
  ...Object.fromEntries(CAMPOS_FICHA.map((campo) => [campo, campo === 'priceAmount' ? precio(ficha) : ficha[campo]])),
  reviewNote: ficha.reviewNote, hiddenReason: ficha.hiddenReason, submittedAt: ficha.submittedAt, reviewedAt: ficha.reviewedAt, publishedAt: ficha.publishedAt,
  updatedAt: ficha.updatedAt,
});

// Matrículas del catálogo activas por curso (para calcular los cupos).
async function ocupados(courseIds, transaction) {
  if (!courseIds.length) return new Map();
  const filas = await Enrollment.findAll({
    where: { courseId: { [Op.in]: courseIds }, status: 'active', source: 'catalog' },
    attributes: ['courseId', [fn('COUNT', col('id')), 'total']], group: ['courseId'], raw: true, transaction,
  });
  return new Map(filas.map((fila) => [Number(fila.courseId), Number(fila.total)]));
}
const cuposLibres = (ficha, usados) => (ficha.capacity ? Math.max(0, ficha.capacity - (usados || 0)) : null);

// Tarjeta pública del catálogo.
const tarjetaDto = (ficha, usados) => ({
  id: ficha.id, courseId: ficha.courseId, title: ficha.course.title, summary: ficha.summary,
  institution: ficha.institution.name, modality: ficha.modality, level: ficha.level, language: ficha.language,
  selfPaced: ficha.selfPaced, startDate: ficha.startDate, durationHours: ficha.durationHours,
  priceAmount: precio(ficha), currency: ficha.currency, seatsLeft: cuposLibres(ficha, usados),
});

// Solo se publica lo que está publicado, de un curso público y publicado, de una institución activa.
const visiblePublico = {
  where: { status: 'published' },
  include: [
    { model: Course, as: 'course', required: true, where: { status: 'published', audience: 'public' }, attributes: ['id', 'title', 'institutionId'] },
    { model: Institution, as: 'institution', required: true, where: { status: 'active' }, attributes: ['id', 'name'] },
  ],
};

// ---------- Público ----------

export async function publicList({ q, level, language, modality, price, page = 1 } = {}) {
  const where = { ...visiblePublico.where };
  if (level) where.level = level;
  if (language) where.language = language;
  if (modality) where.modality = modality;
  if (price === 'free') where.priceAmount = 0;
  if (price === 'paid') where.priceAmount = { [Op.gt]: 0 };
  const include = visiblePublico.include.map((item) => ({ ...item }));
  if (q) {
    const patron = `%${q.replace(/[\\%_]/g, (letra) => `\\${letra}`)}%`;
    where[Op.or] = [{ summary: { [likeOp]: patron } }, { '$course.title$': { [likeOp]: patron } }, { '$institution.name$': { [likeOp]: patron } }];
  }
  const { rows, count } = await CatalogListing.findAndCountAll({
    where, include, order: [['publishedAt', 'DESC'], ['id', 'DESC']], limit: POR_PAGINA, offset: (page - 1) * POR_PAGINA, subQuery: false, distinct: true,
  });
  const usados = await ocupados(rows.map((ficha) => Number(ficha.courseId)));
  return {
    data: rows.map((ficha) => tarjetaDto(ficha, usados.get(Number(ficha.courseId)))),
    meta: pageMeta({ page, limit: POR_PAGINA }, count),
  };
}

// Qué puede hacer quien mira la ficha (sin sesión, con otra cuenta, con su cuenta personal).
async function situacion(user, ficha, libres) {
  if (!user) return { enrolled: false, canEnroll: false, reason: 'login' };
  if (user.role !== 'learner') return { enrolled: false, canEnroll: false, reason: 'role' };
  const matricula = await Enrollment.findOne({ where: { courseId: ficha.courseId, studentId: user.id, status: 'active', source: 'catalog' }, attributes: ['id'] });
  if (matricula) return { enrolled: true, canEnroll: false, reason: 'enrolled' };
  if (user.guardianStatus === 'pending') return { enrolled: false, canEnroll: false, reason: 'guardian' };
  if (libres === 0) return { enrolled: false, canEnroll: false, reason: 'full' };
  // Parte J3: con precio se paga; de 13 a 17 años paga la persona responsable.
  if (precio(ficha) > 0) return { enrolled: false, canEnroll: true, reason: null, needsPayment: true, payer: user.guardianStatus === 'approved' ? 'guardian' : 'self' };
  return { enrolled: false, canEnroll: true, reason: null };
}

export async function publicDetail(user, listingId) {
  const ficha = await CatalogListing.findOne({ where: { ...visiblePublico.where, id: listingId }, include: visiblePublico.include });
  if (!ficha) throw notFound('Curso no encontrado en el catálogo.');
  const [modulos, docentes, usados, sede] = await Promise.all([
    Module.findAll({
      where: { courseId: ficha.courseId }, attributes: ['id', 'title', 'position'],
      include: [{ model: Topic, as: 'topics', required: false, attributes: ['id', 'title', 'position'] }],
      order: [['position', 'ASC'], ['id', 'ASC'], [{ model: Topic, as: 'topics' }, 'position', 'ASC'], [{ model: Topic, as: 'topics' }, 'id', 'ASC']],
    }),
    // Solo el nombre de quienes imparten: nunca su correo.
    User.findAll({ attributes: ['displayName'], include: [{ association: 'taughtCourses', where: { id: ficha.courseId }, attributes: [], through: { attributes: [] } }] }),
    ocupados([Number(ficha.courseId)]),
    ficha.campusId && ficha.modality !== 'virtual' ? Campus.findByPk(ficha.campusId, { attributes: ['name', 'address', 'latitude', 'longitude'] }) : null,
  ]);
  const libres = cuposLibres(ficha, usados.get(Number(ficha.courseId)));
  return {
    ...tarjetaDto(ficha, usados.get(Number(ficha.courseId))),
    description: ficha.description, objectives: ficha.objectives, targetAudience: ficha.targetAudience, requirements: ficha.requirements,
    endDate: ficha.endDate, capacity: ficha.capacity, refundPolicy: ficha.refundPolicy,
    campus: sede ? { name: sede.name, address: sede.address, latitude: Number(sede.latitude), longitude: Number(sede.longitude) } : null,
    teachers: docentes.map((docente) => docente.displayName),
    syllabus: modulos.map((modulo) => ({ title: modulo.title, topics: modulo.topics.map((tema) => tema.title) })),
    viewer: await situacion(user, ficha, libres),
  };
}

// Matrícula inmediata en un curso gratis, con cupo. Los cursos con precio se matriculan al pagar (J3).
export async function enroll(user, listingId) {
  if (user.role !== 'learner') throw forbidden('Los cursos del catálogo se toman con una cuenta personal.');
  exigirCuentaHabilitada(user);
  return sequelize.transaction(async (transaction) => {
    // Se bloquea la ficha para que dos matrículas simultáneas no pasen el cupo.
    const ficha = await CatalogListing.findOne({ where: { ...visiblePublico.where, id: listingId }, include: visiblePublico.include, transaction, lock: { level: transaction.LOCK.UPDATE, of: CatalogListing } });
    if (!ficha) throw notFound('Curso no encontrado en el catálogo.');
    if (precio(ficha) > 0) throw conflict('PAYMENT_REQUIRED', 'Este curso tiene precio: matricúlate pagando desde su página.');
    const existente = await Enrollment.findOne({ where: { courseId: ficha.courseId, studentId: user.id }, transaction });
    if (existente?.status === 'active') throw conflict('ALREADY_ENROLLED', 'Ya estás matriculado en este curso.');
    const usados = (await ocupados([Number(ficha.courseId)], transaction)).get(Number(ficha.courseId)) || 0;
    if (ficha.capacity && usados >= ficha.capacity) throw conflict('COURSE_FULL', 'El curso ya no tiene cupos.');
    if (existente) await existente.update({ status: 'active' }, { transaction });
    else await Enrollment.create({ courseId: ficha.courseId, studentId: user.id, status: 'active', source: 'catalog' }, { transaction });
    await recordAudit({ actor: user, action: 'catalog.enrolled', resourceType: 'course', resourceId: ficha.courseId, metadata: { listingId: ficha.id }, transaction });
    return { courseId: ficha.courseId };
  });
}

// La propia persona deja un curso del catálogo (se conserva su historial, como en un retiro).
export async function leave(user, courseId) {
  if (user.role !== 'learner') throw forbidden();
  const matricula = await Enrollment.findOne({ where: { courseId, studentId: user.id, status: 'active', source: 'catalog' } });
  if (!matricula) throw notFound('Curso no encontrado.');
  await matricula.update({ status: 'withdrawn' });
  await recordAudit({ actor: user, action: 'catalog.left', resourceType: 'course', resourceId: matricula.courseId });
}

// ---------- Docentes y administración ----------

// Un curso pasa a ser público o interno (solo la administración). No se mezclan matrículas de los dos tipos.
export async function setAudience(user, courseId, audience) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (user.role !== 'institution_admin') throw forbidden('Solo la administración decide si un curso es público.');
  if (course.audience === audience) return { audience };
  const activas = await Enrollment.count({ where: { courseId: course.id, status: 'active' } });
  if (activas > 0) throw conflict('HAS_ENROLLMENTS', 'El curso tiene matrículas activas: crea un curso aparte para el otro público.');
  await sequelize.transaction(async (transaction) => {
    await course.update({ audience }, { transaction });
    // Al volver a interno, la ficha sale del catálogo.
    if (audience === 'internal') await CatalogListing.update({ status: 'draft' }, { where: { courseId: course.id, status: { [Op.ne]: 'hidden' } }, transaction });
    await recordAudit({ actor: user, action: `course.audience_${audience}`, resourceType: 'course', resourceId: course.id, transaction });
  });
  return { audience };
}

export async function getListing(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const ficha = await CatalogListing.findOne({ where: { courseId: course.id } });
  return { audience: course.audience, courseStatus: course.status, canReview: user.role === 'institution_admin', listing: ficha ? fichaDto(ficha) : null };
}

export async function saveListing(user, courseId, datos) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (course.audience !== 'public') throw conflict('NOT_PUBLIC', 'Primero la administración debe marcar el curso como público.');
  if (datos.modality !== 'virtual') {
    if (!datos.campusId) throw invalid('Indica la sede para un curso presencial o híbrido.');
    if (!await Campus.findOne({ where: { id: datos.campusId, institutionId: course.institutionId }, attributes: ['id'] })) throw invalid('La sede no es de tu institución.');
  }
  const cambios = Object.fromEntries(CAMPOS_FICHA.map((campo) => [campo, datos[campo] ?? null]));
  if (datos.modality === 'virtual') cambios.campusId = null;
  if (cambios.selfPaced) { cambios.startDate = null; cambios.endDate = null; }

  const ficha = await CatalogListing.findOne({ where: { courseId: course.id } });
  if (!ficha) {
    const nueva = await CatalogListing.create({ ...cambios, courseId: course.id, institutionId: course.institutionId, status: 'draft' });
    await recordAudit({ actor: user, action: 'catalog.listing_created', resourceType: 'course', resourceId: course.id });
    return fichaDto(nueva);
  }
  // Si un docente cambia una ficha publicada o rechazada, vuelve a revisión o a borrador. Una oculta sigue oculta.
  let status = ficha.status;
  if (user.role === 'teacher' && status === 'published') status = 'pending';
  if (status === 'rejected') status = 'draft';
  await ficha.update({ ...cambios, status, ...(status === 'pending' && ficha.status !== 'pending' ? { submittedBy: user.id, submittedAt: clock.now() } : {}) });
  await recordAudit({ actor: user, action: 'catalog.listing_updated', resourceType: 'course', resourceId: course.id, metadata: { status } });
  return fichaDto(ficha);
}

export async function submitListing(user, courseId) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const ficha = await CatalogListing.findOne({ where: { courseId: course.id } });
  if (!ficha) throw notFound('Primero guarda la ficha.');
  if (!['draft', 'rejected'].includes(ficha.status)) throw conflict('NOT_DRAFT', 'La ficha ya está en revisión o publicada.');
  await ficha.update({ status: 'pending', submittedBy: user.id, submittedAt: clock.now(), reviewNote: null });
  await recordAudit({ actor: user, action: 'catalog.listing_submitted', resourceType: 'course', resourceId: course.id });
  return fichaDto(ficha);
}

export async function reviewListing(user, courseId, { decision, note }) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  if (user.role !== 'institution_admin') throw forbidden('Solo la administración publica en el catálogo.');
  const ficha = await CatalogListing.findOne({ where: { courseId: course.id } });
  if (!ficha) throw notFound('El curso no tiene ficha.');
  if (ficha.status === 'hidden') throw conflict('HIDDEN', 'La plataforma ocultó esta ficha. Escribe a soporte para revisarla.');
  if (decision === 'reject' && !note) throw invalid('Explica qué cambiar para que el docente pueda corregirlo.');
  if (decision === 'publish') {
    if (course.audience !== 'public') throw conflict('NOT_PUBLIC', 'El curso no es público.');
    if (course.status !== 'published') throw conflict('COURSE_NOT_PUBLISHED', 'Publica el curso antes de mostrarlo en el catálogo.');
  }
  const estado = { publish: 'published', reject: 'rejected', unpublish: 'draft' }[decision];
  await ficha.update({
    status: estado, reviewedBy: user.id, reviewedAt: clock.now(), reviewNote: note || null,
    ...(estado === 'published' ? { publishedAt: ficha.publishedAt || clock.now() } : {}),
  });
  await recordAudit({ actor: user, action: `catalog.listing_${estado}`, resourceType: 'course', resourceId: course.id, metadata: note ? { note } : undefined });
  return fichaDto(ficha);
}

// Fichas de la institución, para la revisión de la administración.
export async function institutionListings(user, { status } = {}) {
  const fichas = await CatalogListing.findAll({
    where: { institutionId: user.institutionId, ...(status ? { status } : {}) },
    include: [{ model: Course, as: 'course', attributes: ['id', 'title', 'code', 'status'] }],
    order: [['updatedAt', 'DESC']],
  });
  return fichas.map((ficha) => ({ ...fichaDto(ficha), course: { id: ficha.course.id, title: ficha.course.title, code: ficha.course.code, status: ficha.course.status } }));
}

// ---------- Plataforma ----------

// La plataforma ve las fichas publicadas u ocultas (no los datos académicos) y puede ocultarlas con motivo.
export async function platformListings({ status } = {}) {
  const fichas = await CatalogListing.findAll({
    where: { status: status ? status : { [Op.in]: ['published', 'hidden'] } },
    include: [{ model: Course, as: 'course', attributes: ['title'] }, { model: Institution, as: 'institution', attributes: ['name'] }],
    order: [['updatedAt', 'DESC']], limit: 200,
  });
  return fichas.map((ficha) => ({
    id: ficha.id, status: ficha.status, title: ficha.course.title, institution: ficha.institution.name, summary: ficha.summary,
    priceAmount: precio(ficha), currency: ficha.currency, hiddenReason: ficha.hiddenReason, publishedAt: ficha.publishedAt,
  }));
}

export async function moderate(user, listingId, { action, reason }) {
  const ficha = await CatalogListing.findByPk(listingId);
  if (!ficha) throw notFound('Ficha no encontrada.');
  if (action === 'hide') {
    if (ficha.status !== 'published') throw conflict('NOT_PUBLISHED', 'Solo se ocultan fichas publicadas.');
    if (!reason) throw invalid('Escribe el motivo: la institución lo verá.');
    await ficha.update({ status: 'hidden', hiddenBy: user.id, hiddenAt: clock.now(), hiddenReason: reason });
  } else {
    if (ficha.status !== 'hidden') throw conflict('NOT_HIDDEN', 'La ficha no está oculta.');
    await ficha.update({ status: 'published', hiddenBy: null, hiddenAt: null, hiddenReason: null });
  }
  await recordAudit({ actor: user, action: `catalog.listing_${action === 'hide' ? 'hidden' : 'restored'}`, resourceType: 'catalog_listing', resourceId: ficha.id, metadata: reason ? { reason } : undefined });
  return { id: ficha.id, status: ficha.status };
}

