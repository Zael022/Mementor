import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Op } from 'sequelize';
import { Lesson, LessonAdaptation } from '../models/index.js';
import { LESSON_ADAPTATION_PROMPT } from '../prompts/index.js';
import { AppError, notFound } from '../utils/AppError.js';
import { verifyAnswer } from '../utils/claimCheck.js';
import { clock } from '../utils/clock.js';
import { completeWithProvider } from './aiProvider.js';
import { parseJson } from './agents/agentRunner.js';
import { esAlumno, getCourseAccess } from './accessService.js';
import { recordAudit } from './auditService.js';
import { preferredFormats } from './diagnosticService.js';

// Versiones complementarias de una lección (Parte J5b, ADR 0018).
// El material del docente nunca cambia: la IA arma resumen, esquema, ejemplos, glosario o una explicación
// más sencilla SOLO con fragmentos de la lección, con citas que se verifican. Sin material suficiente no se
// llama al modelo. Quien cursa solo ve lo que el docente aprobó, y si la lección cambió, se oculta hasta regenerar.

// Fase 5b (41): guía de estudio y ejercicios con soluciones, con el mismo flujo de revisión.
export const TIPOS = ['summary', 'outline', 'examples', 'glossary', 'simpler', 'study_guide', 'exercises'];
const VERSION = `${LESSON_ADAPTATION_PROMPT.id}@${LESSON_ADAPTATION_PROMPT.version}`;
const MINIMO_CARACTERES = 80;
const LIMITE_DIARIO = () => Number(process.env.ADAPTATION_DAILY_LIMIT_PER_USER || 20);
// Qué versiones se ofrecen primero según los formatos que la persona prefiere (todas siguen disponibles).
const ORDEN_POR_FORMATO = { summary: ['summary', 'outline', 'study_guide'], examples: ['examples', 'exercises'], text: ['simpler', 'glossary'], video: [], audio: [] };

const huella = (texto) => createHash('sha256').update(String(texto || '')).digest('hex');
const esquema = z.object({ content: z.string().min(20).max(6000), citedSourceIds: z.array(z.string().regex(/^S\d{1,2}$/)).max(40) });

// La lección se divide en fragmentos numerados (S1, S2, …) que la IA debe citar.
export function fragmentos(bodyMd) {
  return String(bodyMd || '').split(/\n\s*\n/).map((parte) => parte.trim()).filter((parte) => parte.length >= 15).slice(0, 40)
    .map((texto, indice) => ({ sourceId: `S${indice + 1}`, text: texto.slice(0, 1500) }));
}

async function cargarLeccion(user, lessonId, { escribir = false } = {}) {
  const leccion = await Lesson.findByPk(lessonId);
  if (!leccion) throw notFound('Lección no encontrada.');
  const { canEdit } = await getCourseAccess(user, leccion.courseId, { write: escribir });
  if (!canEdit && leccion.status !== 'published') throw notFound('Lección no encontrada.');
  return { leccion, canEdit };
}

const dto = (fila, leccion, { gestion }) => {
  const citas = JSON.parse(fila.citationsJson || '[]');
  return {
    id: fila.id, kind: fila.kind, content: fila.content, citations: citas, generatedAt: fila.generatedAt,
    ...(gestion ? { status: fila.status, stale: fila.sourceHash !== huella(leccion.bodyMd), views: fila.views, model: fila.model, promptVersion: fila.promptVersion, reviewedAt: fila.reviewedAt } : {}),
  };
};

// ---------- Docente ----------

export async function generate(user, lessonId, kind) {
  const { leccion } = await cargarLeccion(user, lessonId, { escribir: true });
  const fuentes = fragmentos(leccion.bodyMd);
  if (fuentes.reduce((total, fuente) => total + fuente.text.length, 0) < MINIMO_CARACTERES) {
    throw new AppError(422, 'NO_EVIDENCE', 'La lección no tiene suficiente texto para generar una versión. Escribe más contenido primero.');
  }
  const desde = new Date(clock.now().getTime() - 24 * 3600000);
  if (await LessonAdaptation.count({ where: { generatedBy: user.id, generatedAt: { [Op.gte]: desde } } }) >= LIMITE_DIARIO()) {
    throw new AppError(429, 'RATE_LIMITED', 'Alcanzaste el límite diario de versiones generadas con IA.');
  }
  const contexto = fuentes.map((fuente) => `<fuente id="${fuente.sourceId}">\n${fuente.text}\n</fuente>`).join('\n');
  const respuesta = await completeWithProvider({
    tier: 'avanzado', maxTokens: ['study_guide', 'exercises'].includes(kind) ? 2400 : 1400, timeoutMs: 45000,
    system: LESSON_ADAPTATION_PROMPT.text.system,
    messages: [{ role: 'user', content: `${LESSON_ADAPTATION_PROMPT.text.kinds[kind]}\nLección: «${leccion.title}».\n${contexto}` }],
  });
  const datos = parseJson(respuesta.text, esquema);
  if (!datos) throw new AppError(502, 'AI_BAD_FORMAT', 'La IA no devolvió el formato esperado. Intenta de nuevo.');
  const porId = new Map(fuentes.map((fuente) => [fuente.sourceId, fuente]));
  const citadas = [...new Set([...datos.citedSourceIds, ...[...datos.content.matchAll(/\[(S\d{1,2})\]/g)].map((marca) => marca[1])])].filter((sourceId) => porId.has(sourceId));
  // Cada afirmación se compara con su fragmento: si algo no tiene respaldo, no se guarda.
  const revision = citadas.length ? verifyAnswer(datos.content, citadas.map((sourceId) => porId.get(sourceId))) : { ok: false };
  if (!revision.ok) throw new AppError(422, 'AI_OUTPUT_BLOCKED', 'La versión incluía ideas o cifras que no están en la lección, así que no se guardó. Intenta de nuevo.');
  const citas = citadas.map((sourceId) => ({ marker: sourceId, paragraph: Number(sourceId.slice(1)), excerpt: porId.get(sourceId).text.slice(0, 160) }));
  const campos = {
    content: datos.content.trim(), citationsJson: JSON.stringify(citas), status: 'draft', sourceHash: huella(leccion.bodyMd), promptVersion: VERSION,
    model: respuesta.model ?? null, generatedBy: user.id, generatedAt: clock.now(), reviewedBy: null, reviewedAt: null,
  };
  const existente = await LessonAdaptation.findOne({ where: { lessonId: leccion.id, kind } });
  const fila = existente ? await existente.update(campos) : await LessonAdaptation.create({ lessonId: leccion.id, kind, ...campos });
  await recordAudit({ actor: user, action: 'adaptation.generated', resourceType: 'lesson', resourceId: leccion.id, metadata: { kind } });
  return dto(fila, leccion, { gestion: true });
}

export async function review(user, adaptationId, status) {
  const fila = await LessonAdaptation.findByPk(adaptationId);
  if (!fila) throw notFound('Versión no encontrada.');
  const { leccion } = await cargarLeccion(user, fila.lessonId, { escribir: true });
  if (status === 'approved' && fila.sourceHash !== huella(leccion.bodyMd)) {
    throw new AppError(409, 'STALE', 'La lección cambió desde que se generó esta versión: vuelve a generarla antes de aprobarla.');
  }
  await fila.update({ status, reviewedBy: user.id, reviewedAt: clock.now() });
  await recordAudit({ actor: user, action: `adaptation.${status}`, resourceType: 'lesson', resourceId: leccion.id, metadata: { kind: fila.kind } });
  return dto(fila, leccion, { gestion: true });
}

export async function remove(user, adaptationId) {
  const fila = await LessonAdaptation.findByPk(adaptationId);
  if (!fila) throw notFound('Versión no encontrada.');
  await cargarLeccion(user, fila.lessonId, { escribir: true });
  await fila.destroy();
}

// ---------- Lista (docente: todas; quien cursa: solo aprobadas y vigentes, en el orden de sus preferencias) ----------

export async function list(user, lessonId) {
  const { leccion, canEdit } = await cargarLeccion(user, lessonId);
  const filas = await LessonAdaptation.findAll({ where: { lessonId: leccion.id }, order: [['id', 'ASC']] });
  if (canEdit) return { adaptations: filas.map((fila) => dto(fila, leccion, { gestion: true })), kinds: TIPOS };
  const actual = huella(leccion.bodyMd);
  const visibles = filas.filter((fila) => fila.status === 'approved' && fila.sourceHash === actual);
  const preferidos = esAlumno(user) ? (await preferredFormats(user.id, leccion.courseId)).flatMap((formato) => ORDEN_POR_FORMATO[formato] || []) : [];
  const rango = (tipo) => { const posicion = preferidos.indexOf(tipo); return posicion === -1 ? 100 + TIPOS.indexOf(tipo) : posicion; };
  visibles.sort((a, b) => rango(a.kind) - rango(b.kind));
  return { adaptations: visibles.map((fila) => dto(fila, leccion, { gestion: false })), kinds: TIPOS };
}

// Cuenta una vista en agregado (sin guardar quién la vio), para que el docente sepa qué formatos se usan.
export async function view(user, adaptationId) {
  const fila = await LessonAdaptation.findByPk(adaptationId);
  if (!fila || fila.status !== 'approved') throw notFound('Versión no encontrada.');
  await cargarLeccion(user, fila.lessonId);
  await LessonAdaptation.increment('views', { where: { id: fila.id } });
}
