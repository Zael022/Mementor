import path from 'node:path';
import { PersonalDocument, sequelize } from '../models/index.js';
import { AppError, conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { runAgent } from './agents/agentRunner.js';
import { ExtractionError, extractDocument } from './extractionService.js';
import { flagActivo } from './flagService.js';
import { recordAudit } from './auditService.js';

// Fase 5a (47): base de conocimiento personal (RAG privado). Detrás de la flag «personal_rag», que nace apagada.
// Solo se guarda el texto extraído (el archivo no se conserva) y cada búsqueda filtra por la persona de la sesión.
const ROLES = ['student', 'learner'];
export const LIMITES = { documentos: 20, caracteresPorDocumento: 60000, caracteresTotales: 300000 };
const TIPOS = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.txt': 'text/plain', '.md': 'text/markdown' };

async function comprobarAcceso(user) {
  if (!ROLES.includes(user.role)) throw forbidden('La base de conocimiento personal es para estudiantes y aprendices.');
  if (!(await flagActivo(user, 'personal_rag'))) throw new AppError(403, 'FEATURE_DISABLED', 'La base de conocimiento personal todavía no está activada.');
}

const documentoDto = (doc) => ({ id: doc.id, title: doc.title, source: doc.source, fileName: doc.fileName, chars: doc.chars, createdAt: doc.createdAt });

async function uso(userId) {
  const filas = await PersonalDocument.findAll({ where: { userId }, attributes: ['chars'] });
  return { documents: filas.length, chars: filas.reduce((suma, fila) => suma + fila.chars, 0), limits: LIMITES };
}

// Estado para la pantalla: si está apagada solo se informa, sin listar nada.
export async function estado(user) {
  if (!ROLES.includes(user.role)) throw forbidden('La base de conocimiento personal es para estudiantes y aprendices.');
  if (!(await flagActivo(user, 'personal_rag'))) return { enabled: false, documents: [], usage: null };
  const documentos = await PersonalDocument.findAll({ where: { userId: user.id }, attributes: { exclude: ['textContent'] }, order: [['createdAt', 'DESC']] });
  return { enabled: true, documents: documentos.map(documentoDto), usage: await uso(user.id) };
}

// Limpia el texto: sin caracteres de control y con espacios normales.
// eslint-disable-next-line no-control-regex
const limpiar = (texto) => String(texto).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n').trim();

async function guardar(user, { title, source, fileName = null, text }) {
  const contenido = limpiar(text);
  if (contenido.length < 40) throw invalid('El documento no tiene texto suficiente (mínimo 40 caracteres).');
  if (contenido.length > LIMITES.caracteresPorDocumento) throw invalid(`Cada documento puede tener hasta ${LIMITES.caracteresPorDocumento.toLocaleString('es-CR')} caracteres. Divídelo en partes.`);
  return sequelize.transaction(async (transaction) => {
    const filas = await PersonalDocument.findAll({ where: { userId: user.id }, attributes: ['id', 'chars'], transaction, lock: transaction.LOCK.UPDATE });
    if (filas.length >= LIMITES.documentos) throw conflict('KNOWLEDGE_LIMIT', `Puedes guardar hasta ${LIMITES.documentos} documentos.`);
    const usados = filas.reduce((suma, fila) => suma + fila.chars, 0);
    if (usados + contenido.length > LIMITES.caracteresTotales) throw conflict('KNOWLEDGE_LIMIT', 'Tu base personal llegó a su espacio máximo. Borra un documento para agregar otro.');
    const doc = await PersonalDocument.create({ userId: user.id, title: title.trim(), source, fileName, chars: contenido.length, textContent: contenido }, { transaction });
    // La bitácora guarda solo el tamaño, nunca el contenido ni el título.
    await recordAudit({ actor: user, action: 'personal_document.added', resourceType: 'personal_document', resourceId: doc.id, metadata: { chars: contenido.length, source }, transaction });
    return documentoDto(doc);
  });
}

export async function agregarTexto(user, { title, text }) {
  await comprobarAcceso(user);
  return guardar(user, { title, source: 'text', text });
}

// Archivo en memoria (PDF con texto, DOCX, TXT o MD): se extrae el texto y el archivo se descarta.
export async function agregarArchivo(user, archivo, titulo) {
  await comprobarAcceso(user);
  if (!archivo) throw invalid('Adjunta un archivo PDF, DOCX, TXT o MD.');
  const extension = path.extname(archivo.originalname).toLowerCase();
  const tipo = TIPOS[extension];
  if (!tipo) throw invalid('Formato no admitido. Usa PDF con texto, DOCX, TXT o MD.');
  let texto;
  try {
    ({ text: texto } = await extractDocument(archivo.buffer, tipo));
  } catch (error) {
    if (error instanceof ExtractionError) throw invalid(error.message);
    throw error;
  }
  const nombre = path.basename(archivo.originalname).slice(0, 200);
  return guardar(user, { title: (titulo?.trim() || nombre.replace(/\.[^.]+$/, '')).slice(0, 160), source: 'file', fileName: nombre, text: texto });
}

export async function verDocumento(user, id) {
  await comprobarAcceso(user);
  const doc = await PersonalDocument.findOne({ where: { id, userId: user.id } });
  if (!doc) throw notFound('Documento no encontrado.');
  return { ...documentoDto(doc), text: doc.textContent };
}

export async function borrarDocumento(user, id) {
  await comprobarAcceso(user);
  const borrados = await PersonalDocument.destroy({ where: { id, userId: user.id } });
  if (!borrados) throw notFound('Documento no encontrado.');
  await recordAudit({ actor: user, action: 'personal_document.deleted', resourceType: 'personal_document', resourceId: Number(id) });
  return { deleted: true };
}

// Pregunta a los documentos propios. Sin pasajes con evidencia no se llama al modelo.
export async function preguntar(user, question) {
  await comprobarAcceso(user);
  const resultado = await runAgent(user, 'personal_tutor', { question }, { workflow: true });
  if (resultado.status !== 'completed') return { status: 'no_evidence', message: resultado.message, answer: null, sources: [] };
  const citadas = new Set(resultado.result.citations);
  return {
    status: 'completed', answer: resultado.result.answer, enough: resultado.result.enough,
    sources: (resultado.sources || []).filter((fuente) => citadas.has(fuente.id)),
  };
}
