import path from 'node:path';
import { enqueueNotification, rutaEstudiante } from './notificationService.js';
import { Announcement, Institution, KnowledgeSource, Material, Lesson, LessonComment, User, sequelize } from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { readRagConfig } from '../config/rag.js';
import { discardUpload, persistUpload, readStored } from './fileStore.js';
import { getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { removeStoredFiles } from './fileCleanup.js';
import { matchesSignature } from '../utils/fileSignature.js';
import { isIndexableMaterial, materialKnowledgeStates, retireMaterialSource, syncMaterialSource } from './knowledgeService.js';
import {
  cargarConRol, cuentasDeComentarios, puedeAdministrar, puedeComentar, puedeModerar, rolEfectivo, rolesExplicitos,
} from './materialAccessService.js';

// ---------- Anuncios ----------
const announcementDto = (row) => ({
  id: row.id,
  courseId: row.courseId,
  title: row.title,
  body: row.body,
  author: row.author?.id ? { id: row.author.id, displayName: row.author.displayName } : null,
  createdAt: row.createdAt,
});

export async function listAnnouncements(user, courseId) {
  const { course } = await getCourseAccess(user, courseId);
  const rows = await Announcement.findAll({
    where: { courseId: course.id },
    attributes: ['id', 'courseId', 'title', 'body', 'createdAt'],
    include: [{ model: User, as: 'author', attributes: ['id', 'displayName'] }],
    order: [['id', 'DESC']],
    limit: 50,
    raw: true,
    nest: true,
  });
  return rows.map(announcementDto);
}

export async function createAnnouncement(user, courseId, { title, body }) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const row = await sequelize.transaction(async (transaction) => {
    const created = await Announcement.create({ courseId: course.id, authorId: user.id, title, body }, { transaction });
    await enqueueNotification({ courseId: course.id, category: 'publications', event: 'announcement.published', itemType: 'announcement', itemId: created.id, title, transaction });
    return created;
  });
  row.author = user;
  await recordAudit({ actor: user, action: 'announcement.created', resourceType: 'announcement', resourceId: row.id });
  return announcementDto(row);
}

export async function deleteAnnouncement(user, announcementId) {
  const row = announcementId ? await Announcement.findByPk(announcementId) : null;
  if (!row) throw notFound('Anuncio no encontrado.');
  await getCourseAccess(user, row.courseId, { write: true });
  await row.destroy();
}

// ---------- Materiales ----------
const materialDto = (row, knowledge) => ({
  ...(knowledge !== undefined ? { knowledge } : {}),
  id: row.id,
  courseId: row.courseId,
  lessonId: row.lessonId,
  title: row.title,
  kind: row.kind,
  url: row.kind === 'link' ? row.url : null,
  fileName: row.fileName,
  sizeBytes: row.sizeBytes,
  commentPolicy: row.commentPolicy ?? 'course',
  createdAt: row.createdAt,
});

// Lo que la persona puede hacer con el material (componentes 09–11).
const capacidades = (rol, politica, comentarios = 0) => ({
  myRole: rol,
  canComment: puedeComentar(rol, politica),
  canModerate: puedeModerar(rol),
  canManage: puedeAdministrar(rol),
  commentCount: comentarios,
});

// Verifica que la lección sea del curso y devuelve su id (o null si es material general).
async function resolveLesson(lessonId, courseId) {
  if (!lessonId) return null;
  const lesson = await Lesson.findOne({ where: { id: lessonId, courseId } });
  if (!lesson) throw invalid('La lección indicada no pertenece a este curso.');
  return lesson.id;
}

// Lista materiales del curso; el estudiante no ve los de lecciones en borrador.
export async function listMaterials(user, courseId, { lessonId } = {}) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  const where = { courseId: course.id };
  if (lessonId) where.lessonId = lessonId;
  const rows = await Material.findAll({
    where,
    attributes: ['id', 'courseId', 'lessonId', 'title', 'kind', 'url', 'fileName', 'sizeBytes', 'mimeType', 'uploadedBy', 'commentPolicy', 'createdAt'],
    include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'title', 'status'] }],
    order: [['id', 'ASC']],
    raw: true,
    nest: true,
  });
  const visible = rows.filter((row) => canEdit || !row.lessonId || row.lesson?.status === 'published');
  // El estado de indexación solo lo ve quien gestiona el curso.
  const states = canEdit ? await materialKnowledgeStates(visible.filter(isIndexableMaterial).map((row) => row.id)) : null;
  const ids = visible.map((row) => row.id);
  const [explicitos, comentarios] = await Promise.all([rolesExplicitos(user.id, ids), cuentasDeComentarios(ids)]);
  return visible.map((row) => ({
    ...materialDto(row, canEdit ? (isIndexableMaterial(row) ? states.get(row.id) || { state: 'not_indexed' } : { state: 'not_indexable' }) : undefined),
    ...capacidades(rolEfectivo(user, row, { canEdit, explicito: explicitos.get(row.id) }), row.commentPolicy, comentarios.get(row.id) ?? 0),
    lessonTitle: row.lesson?.title ?? null,
  }));
}

// Aviso de material nuevo; el de una lección en borrador no se anuncia (los estudiantes aún no lo ven).
async function avisarMaterial(material, transaction) {
  if (material.lessonId) {
    const leccion = await Lesson.findByPk(material.lessonId, { attributes: ['status'], transaction });
    if (leccion?.status !== 'published') return;
  }
  await enqueueNotification({
    courseId: material.courseId, category: 'publications', event: 'material.published', itemType: 'material', itemId: material.id, title: material.title,
    linkPath: rutaEstudiante('material', material.id, material.courseId, { lessonId: material.lessonId }), transaction,
  });
}

export async function createLinkMaterial(user, courseId, { title, url, lessonId }) {
  const { course } = await getCourseAccess(user, courseId, { write: true });
  const resolved = await resolveLesson(lessonId, course.id);
  const row = await sequelize.transaction(async (transaction) => {
    const created = await Material.create({ courseId: course.id, lessonId: resolved, title, kind: 'link', url, uploadedBy: user.id }, { transaction });
    await avisarMaterial(created, transaction);
    return created;
  });
  return { ...materialDto(row), ...capacidades(rolEfectivo(user, row, { canEdit: true }), row.commentPolicy) };
}

// Guarda un archivo ya recibido en tres pasos: original duradero, registro y auditoría en una transacción,
// e indexación para el tutor. El original solo se borra si el registro no llegó a confirmarse.
export async function createFileMaterial(user, courseId, { title, lessonId, file }) {
  let committed = false;
  try {
    if (!file) throw invalid('Selecciona un archivo permitido (PDF, Word, PowerPoint, Excel, imagen o texto).');
    const { course } = await getCourseAccess(user, courseId, { write: true });
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/]/g, '_').slice(0, 200);
    // La extensión y el tipo los declara el navegador; los primeros bytes confirman el formato real.
    if (!(await matchesSignature(file.path, path.extname(file.filename)))) {
      throw invalid('El contenido del archivo no corresponde a su formato. Sube el archivo original sin renombrarlo.');
    }
    await assertRoomForDocument(course, file.mimetype);
    const resolvedLesson = await resolveLesson(lessonId, course.id);
    const contentSha256 = await persistUpload('materials', file.filename);
    const row = await sequelize.transaction(async (transaction) => {
      const created = await Material.create({
        courseId: course.id,
        lessonId: resolvedLesson,
        title: (title || originalName).slice(0, 180),
        kind: 'file',
        fileName: originalName,
        storedName: file.filename,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        contentSha256,
        uploadedBy: user.id,
      }, { transaction });
      await recordAudit({ actor: user, action: 'material.uploaded', resourceType: 'material', resourceId: created.id, transaction });
      await avisarMaterial(created, transaction);
      return created;
    });
    committed = true;
    // PDF, DOCX y TXT pasan a ser fuentes del tutor. Si la indexación falla, el material queda guardado
    // y la fuente se puede reintentar desde «Fuentes del tutor».
    let knowledge = { state: 'not_indexable' };
    if (isIndexableMaterial(row)) {
      try {
        const result = await syncMaterialSource(row, { actor: user });
        knowledge = (await materialKnowledgeStates([row.id])).get(row.id) || { state: result?.version?.state || 'pending' };
      } catch {
        knowledge = { state: 'error', errorCode: 'INDEX_FAILED' };
      }
    }
    return { ...materialDto(row, knowledge), ...capacidades(rolEfectivo(user, row, { canEdit: true }), row.commentPolicy) };
  } catch (error) {
    if (file?.filename && !committed) await discardUpload('materials', file.filename);
    throw error;
  }
}

async function loadMaterial(user, materialId, { write = false } = {}) {
  const row = materialId ? await Material.findByPk(materialId, { include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'status'] }] }) : null;
  if (!row) throw notFound('Material no encontrado.');
  const { canEdit } = await getCourseAccess(user, row.courseId, { write });
  if (!canEdit && row.lesson && row.lesson.status !== 'published') throw notFound('Material no encontrado.');
  return row;
}

// Entrega el original solo a quien tiene acceso al curso.
export async function getMaterialFile(user, materialId) {
  const row = await loadMaterial(user, materialId);
  if (row.kind !== 'file') throw invalid('Este material es un enlace, no un archivo.');
  const buffer = await readStored('materials', row.storedName);
  return { buffer, fileName: row.fileName, mimeType: row.mimeType, sha256: row.contentSha256 };
}

// Quitar el material exige poder editarlo (dueño, dirección o editor); un docente limitado a lector no puede.
export async function deleteMaterial(user, materialId) {
  await getCourseAccessForWrite(user, materialId);
  const { material: row, rol } = await cargarConRol(user, materialId);
  if (!puedeModerar(rol)) throw forbidden('No puedes quitar este material.');
  await retireMaterialSource(row, 'material_deleted', { actor: user });
  await row.destroy();
  if (row.kind === 'file') await removeStoredFiles([row.storedName]);
}

async function getCourseAccessForWrite(user, materialId) {
  const row = materialId ? await Material.findByPk(materialId, { attributes: ['courseId'] }) : null;
  if (!row) throw notFound('Material no encontrado.');
  await getCourseAccess(user, row.courseId, { write: true });
}

// Revisa el tope de documentos antes de guardar un archivo que el tutor indexará.
async function assertRoomForDocument(course, mimeType) {
  if (!isIndexableMaterial({ kind: 'file', mimeType })) return;
  const institution = await Institution.findByPk(course.institutionId);
  const limit = institution?.maxDocuments ?? readRagConfig().maxDocuments;
  const used = await KnowledgeSource.count({ where: { institutionId: course.institutionId, status: 'active', origin: ['material', 'drive'] } });
  if (used >= limit) throw conflict('DOCUMENT_LIMIT', `La institución alcanzó su tope de ${limit} documentos para el tutor. Retira alguno o pide ampliar el tope.`);
}

// ---------- Preguntas y respuestas de una lección ----------
async function loadLesson(user, lessonId) {
  const lesson = lessonId ? await Lesson.findByPk(lessonId) : null;
  if (!lesson) throw notFound('Lección no encontrada.');
  const access = await getCourseAccess(user, lesson.courseId);
  if (!access.canEdit && lesson.status !== 'published') throw notFound('Lección no encontrada.');
  return { lesson, ...access };
}

const commentDto = (row, user, canEdit) => ({
  id: row.id,
  parentId: row.parentId,
  body: row.body,
  author: { id: row.author.id, displayName: row.author.displayName, isStaff: ['teacher', 'institution_admin'].includes(row.author.role) },
  canDelete: canEdit || row.authorId === user.id,
  createdAt: row.createdAt,
});

export async function listComments(user, lessonId) {
  const { lesson, canEdit } = await loadLesson(user, lessonId);
  const rows = await LessonComment.findAll({
    where: { lessonId: lesson.id },
    include: [{ model: User, as: 'author', attributes: ['id', 'displayName', 'role'] }],
    order: [['id', 'ASC']],
    limit: 300,
  });
  return rows.map((row) => commentDto(row, user, canEdit));
}

export async function createComment(user, lessonId, { body, parentId }) {
  const { lesson, canEdit } = await loadLesson(user, lessonId);
  let parent = null;
  if (parentId) {
    parent = await LessonComment.findOne({ where: { id: parentId, lessonId: lesson.id } });
    if (!parent) throw invalid('El comentario al que respondes no existe en esta lección.');
  }
  // Las respuestas se agrupan en un solo nivel bajo la pregunta original.
  const row = await LessonComment.create({
    courseId: lesson.courseId, lessonId: lesson.id, authorId: user.id, parentId: parent ? (parent.parentId || parent.id) : null, body,
  });
  row.author = user;
  return commentDto(row, user, canEdit);
}

export async function deleteComment(user, commentId) {
  const row = commentId ? await LessonComment.findByPk(commentId) : null;
  if (!row) throw notFound('Comentario no encontrado.');
  const { canEdit } = await getCourseAccess(user, row.courseId);
  if (!canEdit && row.authorId !== user.id) throw forbidden('Solo puedes borrar tus propios comentarios.');
  await row.destroy();
}
