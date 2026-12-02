import { Op, Sequelize } from 'sequelize';
import {
  Announcement, Assessment, Assignment, ClassSession, KnowledgeSource, Lesson, Material, Module, QuickQuiz, SourceVersion, Topic, User, UserPreference,
} from '../models/index.js';
import { invalid, notFound } from '../utils/AppError.js';
import { appTimeZone, dayKey } from '../utils/clock.js';
import { getCourseAccess } from './accessService.js';
import { isPostgres } from '../config/database.js';

// Búsqueda del curso (Parte D): encuentra lo publicado en un curso y alimenta el calendario de publicaciones.
// El texto de cada curso es acotado, así que título, descripción y nombre de archivo se comparan en memoria
// con la misma normalización (sin tildes ni mayúsculas) que usa el resaltado del navegador. El texto de los
// documentos indexados puede ser largo: se filtra primero en la base con LIKE (ILIKE en PostgreSQL), con comodines escapados.

export const TIPOS_BUSQUEDA = ['announcement', 'material', 'lesson', 'assignment', 'session', 'recording', 'assessment', 'quiz', 'document'];
const LARGO_FRAGMENTO = 180;
const MAX_DOCUMENTOS = 40;

// Quita tildes y mayúsculas. Devuelve también, por cada carácter normalizado, su posición en el texto original.
export function normalizarConMapa(texto = '') {
  let norm = '';
  const mapa = [];
  for (let i = 0; i < texto.length; i += 1) {
    const plano = texto[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (const letra of plano) { norm += letra; mapa.push(i); }
  }
  return { norm, mapa };
}
export const normalizar = (texto = '') => normalizarConMapa(texto).norm;

export function terminosDe(q = '') {
  return [...new Set(normalizar(q).split(/\s+/).filter(Boolean))].slice(0, 8);
}

// Markdown y espacios a texto corrido, para mostrar un fragmento legible.
export function textoPlano(texto = '') {
  return String(texto)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Fragmento alrededor del primer término encontrado (o el inicio si no hay términos).
export function fragmento(texto, terminos) {
  const plano = textoPlano(texto);
  if (!plano) return '';
  const { norm, mapa } = normalizarConMapa(plano);
  let posicion = -1;
  for (const termino of terminos) {
    const encontrado = norm.indexOf(termino);
    if (encontrado >= 0 && (posicion < 0 || encontrado < posicion)) posicion = encontrado;
  }
  if (posicion < 0) return plano.length > LARGO_FRAGMENTO ? `${plano.slice(0, LARGO_FRAGMENTO).trimEnd()}…` : plano;
  const centro = mapa[posicion];
  const inicio = Math.max(0, centro - 60);
  const fin = Math.min(plano.length, inicio + LARGO_FRAGMENTO);
  return `${inicio > 0 ? '…' : ''}${plano.slice(inicio, fin).trim()}${fin < plano.length ? '…' : ''}`;
}

const escaparLike = (texto) => texto.replace(/[\\%_]/g, (letra) => `\\${letra}`);

// El término ya viene sin tildes y en minúsculas. MySQL compara así por su intercalación (ai_ci);
// PostgreSQL no: se quitan tildes y mayúsculas del texto con translate(lower(...)) antes de comparar.
const CON_TILDE = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const SIN_TILDE = 'aaaaaeeeeiiiiooooouuuunc';
function contieneTermino(termino) {
  const patron = `%${escaparLike(termino)}%`;
  if (!isPostgres) return { textContent: { [Op.like]: patron } };
  return Sequelize.where(Sequelize.fn('translate', Sequelize.fn('lower', Sequelize.col('text_content')), CON_TILDE, SIN_TILDE), { [Op.like]: patron });
}

async function zonaDe(user) {
  const fila = await UserPreference.findOne({ where: { userId: user.id }, attributes: ['timeZone'] });
  return fila?.timeZone || appTimeZone();
}

// Carga lo que hay en los cursos con su fecha de publicación. Con `desde`/`hasta` solo trae lo publicado en ese rango
// (lo usa el calendario); sin rango trae todo, incluidos los borradores para quien gestiona.
export async function cargarElementos(courseIds, { staff, desde = null, hasta = null } = {}) {
  if (!courseIds.length) return [];
  const rango = desde && hasta ? { [Op.between]: [desde, hasta] } : null;
  const publicado = (campo) => (rango ? { [campo]: rango } : {});
  const soloVisible = (estados) => (staff && !rango ? {} : { status: estados });

  const [anuncios, materiales, lecciones, tareas, sesiones, grabaciones, evaluaciones, quizzes] = await Promise.all([
    Announcement.findAll({ where: { courseId: courseIds, ...publicado('createdAt') }, attributes: ['id', 'courseId', 'authorId', 'title', 'body', 'createdAt', 'updatedAt'] }),
    Material.findAll({
      where: { courseId: courseIds, ...publicado('createdAt') },
      attributes: ['id', 'courseId', 'lessonId', 'title', 'kind', 'url', 'fileName', 'uploadedBy', 'createdAt', 'updatedAt'],
      include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'title', 'status', 'topicId'] }],
    }),
    Lesson.findAll({ where: { courseId: courseIds, ...soloVisible(['published']), ...publicado('publishedAt') }, attributes: ['id', 'courseId', 'topicId', 'title', 'bodyMd', 'videoUrl', 'status', 'publishedAt', 'createdAt', 'updatedAt'] }),
    Assignment.findAll({ where: { courseId: courseIds, ...soloVisible(['published']), ...publicado('publishedAt') }, attributes: ['id', 'courseId', 'topicId', 'title', 'instructions', 'dueAt', 'status', 'publishedAt', 'createdAt', 'updatedAt'] }),
    rango ? [] : ClassSession.findAll({ where: { courseId: courseIds, ...(staff ? {} : { status: 'scheduled' }) }, attributes: ['id', 'courseId', 'topicId', 'title', 'description', 'startsAt', 'status', 'createdBy', 'recordingUrl', 'recordingPublishedAt', 'createdAt', 'updatedAt'] }),
    ClassSession.findAll({ where: { courseId: courseIds, recordingUrl: { [Op.ne]: null }, recordingPublishedAt: rango || { [Op.ne]: null } }, attributes: ['id', 'courseId', 'topicId', 'title', 'description', 'startsAt', 'createdBy', 'recordingUrl', 'recordingPublishedAt', 'updatedAt'] }),
    Assessment.findAll({ where: { courseId: courseIds, ...soloVisible(['published', 'closed']), ...publicado('publishedAt') }, attributes: ['id', 'courseId', 'topicId', 'title', 'status', 'publishedAt', 'createdAt', 'updatedAt'] }),
    QuickQuiz.findAll({ where: { courseId: courseIds, ...soloVisible(['published']), ...publicado('publishedAt') }, attributes: ['id', 'courseId', 'title', 'status', 'createdBy', 'publishedAt', 'createdAt', 'updatedAt'] }),
  ]);

  const base = (fila, extra) => ({ id: fila.id, courseId: fila.courseId, title: fila.title, updatedAt: fila.updatedAt, ...extra });
  const elementos = [];
  for (const fila of anuncios) elementos.push(base(fila, { type: 'announcement', text: fila.body, date: fila.createdAt, authorId: fila.authorId, draft: false }));
  for (const fila of materiales) {
    // El material de una lección en borrador solo lo ve quien gestiona el curso.
    const oculto = fila.lesson && fila.lesson.status !== 'published';
    if (oculto && (!staff || rango)) continue;
    elementos.push(base(fila, {
      type: 'material', text: fila.kind === 'link' ? fila.url : '', fileName: fila.fileName, hasFile: fila.kind === 'file', date: fila.createdAt,
      authorId: fila.uploadedBy, lessonId: fila.lessonId, lessonTitle: fila.lesson?.title ?? null, topicId: fila.lesson?.topicId ?? null, draft: Boolean(oculto),
    }));
  }
  for (const fila of lecciones) elementos.push(base(fila, { type: 'lesson', text: fila.bodyMd, topicId: fila.topicId, date: fila.publishedAt, createdAt: fila.createdAt, draft: fila.status === 'draft', hasVideo: Boolean(fila.videoUrl) }));
  for (const fila of tareas) elementos.push(base(fila, { type: 'assignment', text: fila.instructions, topicId: fila.topicId, date: fila.publishedAt, createdAt: fila.createdAt, draft: fila.status === 'draft', dueAt: fila.dueAt }));
  for (const fila of sesiones) elementos.push(base(fila, { type: 'session', text: fila.description, topicId: fila.topicId, date: fila.createdAt, authorId: fila.createdBy, startsAt: fila.startsAt, cancelled: fila.status === 'cancelled', draft: false }));
  for (const fila of grabaciones) elementos.push(base(fila, { type: 'recording', title: `Grabación: ${fila.title}`, text: fila.description, topicId: fila.topicId, date: fila.recordingPublishedAt, authorId: fila.createdBy, startsAt: fila.startsAt, draft: false }));
  for (const fila of evaluaciones) elementos.push(base(fila, { type: 'assessment', text: '', topicId: fila.topicId, date: fila.publishedAt, createdAt: fila.createdAt, draft: fila.status === 'draft', closed: fila.status === 'closed' }));
  for (const fila of quizzes) elementos.push(base(fila, { type: 'quiz', text: '', date: fila.publishedAt, createdAt: fila.createdAt, authorId: fila.createdBy, draft: fila.status === 'draft', archived: fila.status === 'archived' }));
  return elementos;
}

// Documentos indexados (texto extraído de los materiales) que contienen todos los términos.
async function buscarEnDocumentos(courseId, terminos, { staff }) {
  const utiles = terminos.filter((termino) => termino.length >= 2);
  if (!utiles.length) return [];
  const fuentes = await KnowledgeSource.findAll({
    where: { courseId, origin: 'material', status: 'active', activeVersionId: { [Op.ne]: null } },
    attributes: ['id', 'title', 'materialId', 'activeVersionId'],
    include: [{ model: Material, as: 'material', attributes: ['id', 'title', 'fileName', 'kind', 'lessonId', 'uploadedBy', 'createdAt', 'updatedAt'], include: [{ model: Lesson, as: 'lesson', attributes: ['id', 'title', 'status', 'topicId'] }] }],
  });
  const visibles = fuentes.filter((fuente) => fuente.material && (staff || !fuente.material.lesson || fuente.material.lesson.status === 'published'));
  if (!visibles.length) return [];
  const versiones = await SourceVersion.findAll({
    where: {
      id: visibles.map((fuente) => fuente.activeVersionId), courseId, state: 'ready', textPurgedAt: null,
      [Op.and]: utiles.map((termino) => contieneTermino(termino)),
    },
    attributes: ['id', 'sourceId', 'textContent'],
    limit: MAX_DOCUMENTOS,
  });
  const porVersion = new Map(visibles.map((fuente) => [fuente.activeVersionId, fuente]));
  return versiones.map((version) => {
    const { material } = porVersion.get(version.id);
    return {
      type: 'document', id: material.id, courseId, title: material.title, fileName: material.fileName, hasFile: material.kind === 'file',
      snippetSource: version.textContent, date: material.createdAt, updatedAt: material.updatedAt, authorId: material.uploadedBy,
      lessonId: material.lessonId, lessonTitle: material.lesson?.title ?? null, topicId: material.lesson?.topicId ?? null,
      draft: Boolean(material.lesson && material.lesson.status !== 'published'),
    };
  });
}

// Ordena por fecha de publicación (los borradores, sin fecha, por su creación).
const fechaOrden = (item) => new Date(item.date || item.createdAt || 0).getTime();

export async function searchCourse(user, courseId, filtros) {
  const { course, canEdit } = await getCourseAccess(user, courseId);
  const staff = canEdit;
  const zona = await zonaDe(user);
  const terminos = terminosDe(filtros.q);

  const [elementos, modulos, temas] = await Promise.all([
    cargarElementos([course.id], { staff }),
    Module.findAll({ where: { courseId: course.id }, attributes: ['id', 'title', 'position'], order: [['position', 'ASC'], ['id', 'ASC']] }),
    Topic.findAll({ where: { courseId: course.id }, attributes: ['id', 'moduleId', 'title', 'position'], order: [['position', 'ASC'], ['id', 'ASC']] }),
  ]);
  const temaPorId = new Map(temas.map((tema) => [tema.id, tema]));
  const moduloPorId = new Map(modulos.map((modulo) => [modulo.id, modulo]));

  // Coincidencias por texto en título, descripción, nombre de archivo y lección.
  let encontrados = elementos.map((item) => {
    if (!terminos.length) return { ...item, score: 0 };
    const titulo = normalizar(item.title);
    const resto = normalizar([item.text, item.fileName, item.lessonTitle].filter(Boolean).join(' '));
    if (!terminos.every((termino) => titulo.includes(termino) || resto.includes(termino))) return null;
    return { ...item, score: terminos.filter((termino) => titulo.includes(termino)).length * 3 + terminos.length };
  }).filter(Boolean);
  if (terminos.length) {
    const documentos = await buscarEnDocumentos(course.id, terminos, { staff });
    encontrados.push(...documentos.filter((doc) => staff || !doc.draft).map((doc) => ({ ...doc, score: 1 })));
  }

  // Autores disponibles para el filtro (de todo el curso, no solo de lo encontrado).
  const idsAutores = [...new Set(elementos.map((item) => item.authorId).filter(Boolean))];
  const autores = idsAutores.length ? await User.findAll({ where: { id: idsAutores }, attributes: ['id', 'displayName'] }) : [];
  const nombreAutor = new Map(autores.map((autor) => [autor.id, autor.displayName]));

  let claseDia = null;
  let claseId = null;
  if (filtros.sessionId) {
    const sesion = await ClassSession.findOne({ where: { id: filtros.sessionId, courseId: course.id }, attributes: ['id', 'startsAt', 'status'] });
    if (!sesion || (!staff && sesion.status !== 'scheduled')) throw notFound('Clase no encontrada.');
    claseDia = dayKey(sesion.startsAt, zona);
    claseId = sesion.id;
  }

  const tipos = filtros.types?.length ? new Set(filtros.types) : null;
  encontrados = encontrados.filter((item) => {
    if (tipos && !tipos.has(item.type)) return false;
    const tema = item.topicId ? temaPorId.get(item.topicId) : null;
    if (filtros.topicId && item.topicId !== filtros.topicId) return false;
    if (filtros.moduleId && tema?.moduleId !== filtros.moduleId) return false;
    if (filtros.authorId && item.authorId !== filtros.authorId) return false;
    if (filtros.withFile && !item.hasFile) return false;
    const dia = item.date ? dayKey(new Date(item.date), zona) : null;
    if ((filtros.from || filtros.to) && !dia) return false;
    if (filtros.from && dia < filtros.from) return false;
    if (filtros.to && dia > filtros.to) return false;
    if (claseDia) {
      const vinculado = ['session', 'recording'].includes(item.type) && item.id === claseId;
      if (!vinculado && dia !== claseDia) return false;
    }
    return true;
  });

  const signo = filtros.order === 'oldest' ? 1 : -1;
  encontrados.sort((a, b) => (terminos.length && filtros.order === 'relevance' ? b.score - a.score : 0) || signo * (fechaOrden(a) - fechaOrden(b)) || a.id - b.id);

  const conteo = Object.fromEntries(TIPOS_BUSQUEDA.map((tipo) => [tipo, 0]));
  for (const item of encontrados) conteo[item.type] += 1;
  const total = encontrados.length;
  const totalPages = Math.max(1, Math.ceil(total / filtros.limit));
  const pagina = encontrados.slice((filtros.page - 1) * filtros.limit, filtros.page * filtros.limit);

  const primera = elementos.reduce((min, item) => (item.date && new Date(item.date) < min ? new Date(item.date) : min), new Date(course.createdAt));
  return {
    items: pagina.map((item) => {
      const tema = item.topicId ? temaPorId.get(item.topicId) : null;
      const modulo = tema ? moduloPorId.get(tema.moduleId) : null;
      return {
        type: item.type, id: item.id, title: item.title, snippet: fragmento(item.snippetSource ?? item.text ?? '', terminos),
        publishedAt: item.date || null, updatedAt: item.updatedAt, draft: Boolean(item.draft),
        fileName: item.fileName || null, hasFile: Boolean(item.hasFile), lessonId: item.lessonId || null, lessonTitle: item.lessonTitle || null,
        topicId: tema?.id ?? null, topicTitle: tema?.title ?? null, moduleId: modulo?.id ?? null, moduleTitle: modulo?.title ?? null,
        author: item.authorId ? { id: item.authorId, name: nombreAutor.get(item.authorId) || 'Persona del curso' } : null,
        dueAt: item.dueAt || null, startsAt: item.startsAt || null, cancelled: Boolean(item.cancelled), closed: Boolean(item.closed),
      };
    }),
    meta: { page: filtros.page, limit: filtros.limit, total, totalPages },
    counts: conteo,
    options: {
      modules: modulos.map((modulo) => ({ id: modulo.id, title: modulo.title })),
      topics: temas.map((tema) => ({ id: tema.id, moduleId: tema.moduleId, title: tema.title })),
      authors: autores.map((autor) => ({ id: autor.id, name: autor.displayName })).sort((a, b) => a.name.localeCompare(b.name, 'es')),
      courseStart: dayKey(primera, zona),
      timeZone: zona,
    },
  };
}

// Publicaciones de varios cursos en un rango (para el calendario). Solo lo ya publicado, con su fecha original.
export async function publicacionesEnRango(user, cursos, desde, hasta) {
  if (desde > hasta) throw invalid('Rango de fechas no válido.');
  const titulo = new Map(cursos.map((curso) => [curso.id, curso.title]));
  const elementos = await cargarElementos(cursos.map((curso) => curso.id), { staff: user.role !== 'student', desde, hasta });
  return elementos
    .filter((item) => item.date && !item.draft)
    .map((item) => ({
      type: 'published', kind: item.type, id: `${item.type}-${item.id}`, itemId: item.id, courseId: item.courseId, courseTitle: titulo.get(item.courseId),
      title: item.title, at: item.date, lessonId: item.lessonId || null,
    }));
}
