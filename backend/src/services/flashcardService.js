import { Op } from 'sequelize';
import { Flashcard, FlashcardDeck, PersonalDocument, PersonalNote, sequelize } from '../models/index.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { FSRS, retrievability, scheduleReview } from '../utils/spacedRepetition.js';
import { runAgent } from './agents/agentRunner.js';
import { flagActivo } from './flagService.js';

// Fase 5a (46): tarjetas de estudio privadas con repaso espaciado (el mismo FSRS de los temas).
// La IA solo propone tarjetas a partir de un texto de la persona; ella elige cuáles guardar y puede editarlas.
const ROLES = ['student', 'learner'];
export const MAX_MAZOS = 50;
export const MAX_TARJETAS_POR_MAZO = 500;
export const MAX_TARJETAS = 2000;
const DIA_MS = 24 * 3600 * 1000;

function comprobarRol(user) {
  if (!ROLES.includes(user.role)) throw forbidden('Las tarjetas de estudio son para estudiantes y aprendices.');
}

const tarjetaDto = (tarjeta, ahora = clock.now()) => {
  const nueva = !tarjeta.lastReviewedAt;
  const dias = nueva ? 0 : (ahora.getTime() - new Date(tarjeta.lastReviewedAt).getTime()) / DIA_MS;
  return {
    id: tarjeta.id, deckId: tarjeta.deckId, front: tarjeta.front, back: tarjeta.back, aiGenerated: Boolean(tarjeta.aiGenerated),
    status: nueva ? 'new' : (new Date(tarjeta.dueAt) <= ahora ? 'due' : 'scheduled'),
    dueAt: tarjeta.dueAt, reps: tarjeta.reps, lapses: tarjeta.lapses,
    // Estimación del modelo de repaso, no una medida del conocimiento.
    recallPct: nueva ? null : Math.round(retrievability(dias, Number(tarjeta.stability)) * 100),
  };
};

async function mazoPropio(user, id) {
  const mazo = await FlashcardDeck.findOne({ where: { id, userId: user.id } });
  if (!mazo) throw notFound('Mazo no encontrado.');
  return mazo;
}

async function tarjetaPropia(user, id) {
  const tarjeta = await Flashcard.findOne({ where: { id, userId: user.id } });
  if (!tarjeta) throw notFound('Tarjeta no encontrada.');
  return tarjeta;
}

const pendientesWhere = (userId, ahora) => ({ userId, [Op.or]: [{ dueAt: null }, { dueAt: { [Op.lte]: ahora } }] });

export async function listarMazos(user) {
  comprobarRol(user);
  const ahora = clock.now();
  const mazos = await FlashcardDeck.findAll({ where: { userId: user.id }, order: [['updatedAt', 'DESC']] });
  const tarjetas = await Flashcard.findAll({ where: { userId: user.id }, attributes: ['deckId', 'dueAt'] });
  return mazos.map((mazo) => {
    const propias = tarjetas.filter((tarjeta) => Number(tarjeta.deckId) === Number(mazo.id));
    return {
      id: mazo.id, title: mazo.title, topic: mazo.topic, updatedAt: mazo.updatedAt,
      cards: propias.length, due: propias.filter((tarjeta) => !tarjeta.dueAt || new Date(tarjeta.dueAt) <= ahora).length,
    };
  });
}

export async function crearMazo(user, { title, topic }) {
  comprobarRol(user);
  if (await FlashcardDeck.count({ where: { userId: user.id } }) >= MAX_MAZOS) throw conflict('DECK_LIMIT', `Puedes tener hasta ${MAX_MAZOS} mazos.`);
  const mazo = await FlashcardDeck.create({ userId: user.id, title: title.trim(), topic: topic?.trim() || null });
  return { id: mazo.id, title: mazo.title, topic: mazo.topic, cards: 0, due: 0 };
}

export async function verMazo(user, id) {
  comprobarRol(user);
  const mazo = await mazoPropio(user, id);
  const tarjetas = await Flashcard.findAll({ where: { deckId: mazo.id, userId: user.id }, order: [['createdAt', 'ASC'], ['id', 'ASC']] });
  const ahora = clock.now();
  return { id: mazo.id, title: mazo.title, topic: mazo.topic, cards: tarjetas.map((tarjeta) => tarjetaDto(tarjeta, ahora)) };
}

export async function actualizarMazo(user, id, { title, topic }) {
  comprobarRol(user);
  const mazo = await mazoPropio(user, id);
  await mazo.update({ ...(title !== undefined ? { title: title.trim() } : {}), ...(topic !== undefined ? { topic: topic?.trim() || null } : {}) });
  return verMazo(user, id);
}

export async function borrarMazo(user, id) {
  comprobarRol(user);
  const mazo = await mazoPropio(user, id);
  await sequelize.transaction(async (transaction) => {
    await Flashcard.destroy({ where: { deckId: mazo.id }, transaction });
    await mazo.destroy({ transaction });
  });
  return { deleted: true };
}

// Guarda una o varias tarjetas (las propuestas por la IA llegan marcadas para mostrarlas como tales).
export async function agregarTarjetas(user, id, tarjetas) {
  comprobarRol(user);
  const mazo = await mazoPropio(user, id);
  await sequelize.transaction(async (transaction) => {
    const enMazo = await Flashcard.count({ where: { deckId: mazo.id }, transaction });
    const total = await Flashcard.count({ where: { userId: user.id }, transaction });
    if (enMazo + tarjetas.length > MAX_TARJETAS_POR_MAZO) throw conflict('CARD_LIMIT', `Un mazo puede tener hasta ${MAX_TARJETAS_POR_MAZO} tarjetas.`);
    if (total + tarjetas.length > MAX_TARJETAS) throw conflict('CARD_LIMIT', `Puedes tener hasta ${MAX_TARJETAS} tarjetas en total.`);
    await Flashcard.bulkCreate(tarjetas.map((tarjeta) => ({
      deckId: mazo.id, userId: user.id, front: tarjeta.front.trim(), back: tarjeta.back.trim(), aiGenerated: Boolean(tarjeta.aiGenerated),
    })), { transaction });
    // Marca el mazo como usado hace poco (ordena la lista).
    await FlashcardDeck.update({ title: mazo.title }, { where: { id: mazo.id }, transaction });
  });
  return verMazo(user, id);
}

// Editar una tarjeta: si cambia el texto, deja de marcarse como de la IA (ya es de la persona).
export async function actualizarTarjeta(user, id, { front, back }) {
  comprobarRol(user);
  const tarjeta = await tarjetaPropia(user, id);
  const cambios = {};
  if (front !== undefined) cambios.front = front.trim();
  if (back !== undefined) cambios.back = back.trim();
  if ((cambios.front && cambios.front !== tarjeta.front) || (cambios.back && cambios.back !== tarjeta.back)) cambios.aiGenerated = false;
  await tarjeta.update(cambios);
  return tarjetaDto(tarjeta);
}

export async function borrarTarjeta(user, id) {
  comprobarRol(user);
  const tarjeta = await tarjetaPropia(user, id);
  await tarjeta.destroy();
  return { deleted: true };
}

// Tarjetas para repasar hoy: primero las vencidas (las más atrasadas) y luego las nuevas.
export async function pendientes(user, { deckId } = {}) {
  comprobarRol(user);
  const ahora = clock.now();
  const where = pendientesWhere(user.id, ahora);
  if (deckId) {
    await mazoPropio(user, deckId);
    where.deckId = deckId;
  }
  const tarjetas = await Flashcard.findAll({ where, order: [['dueAt', 'ASC'], ['id', 'ASC']], limit: 200 });
  const vencidas = tarjetas.filter((tarjeta) => tarjeta.dueAt);
  const nuevas = tarjetas.filter((tarjeta) => !tarjeta.dueAt);
  return { cards: [...vencidas, ...nuevas].slice(0, 30).map((tarjeta) => tarjetaDto(tarjeta, ahora)), total: tarjetas.length };
}

// Aplica la nota de repaso (1 otra vez, 2 difícil, 3 bien, 4 fácil) con FSRS.
export async function repasar(user, id, grade) {
  comprobarRol(user);
  return sequelize.transaction(async (transaction) => {
    const tarjeta = await Flashcard.findOne({ where: { id, userId: user.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!tarjeta) throw notFound('Tarjeta no encontrada.');
    const ahora = clock.now();
    const previo = tarjeta.lastReviewedAt ? { stability: tarjeta.stability, difficulty: tarjeta.difficulty, lastReviewedAt: tarjeta.lastReviewedAt } : null;
    const siguiente = scheduleReview(previo, grade, ahora);
    await tarjeta.update({
      stability: siguiente.stability, difficulty: siguiente.difficulty, dueAt: siguiente.dueAt, lastReviewedAt: ahora,
      reps: tarjeta.reps + 1, lapses: tarjeta.lapses + (grade === 1 && previo ? 1 : 0), lastGrade: grade,
    }, { transaction });
    return { ...tarjetaDto(tarjeta, ahora), scheduledDays: siguiente.scheduledDays, algorithmVersion: FSRS.version };
  });
}

// Propuestas de la IA a partir de un apunte, un documento de la base personal o un texto pegado. No se guarda nada.
export async function generar(user, { noteId, documentId, text, count }) {
  comprobarRol(user);
  let fuente = text?.trim() || '';
  if (noteId) {
    const apunte = await PersonalNote.findOne({ where: { id: noteId, userId: user.id } });
    if (!apunte) throw notFound('Apunte no encontrado.');
    fuente = `${apunte.title}\n${apunte.body}`;
  } else if (documentId) {
    if (!(await flagActivo(user, 'personal_rag'))) throw forbidden('La base de conocimiento personal no está activada.');
    const documento = await PersonalDocument.findOne({ where: { id: documentId, userId: user.id } });
    if (!documento) throw notFound('Documento no encontrado.');
    fuente = `${documento.title}\n${documento.textContent}`;
  }
  if (fuente.length < 80) throw invalid('El texto es muy corto para crear tarjetas (mínimo 80 caracteres).');
  const resultado = await runAgent(user, 'flashcard_generator', { text: fuente.slice(0, 12000), count }, { workflow: true });
  if (resultado.status !== 'completed') return { status: 'no_evidence', message: resultado.message, cards: [] };
  return { status: 'completed', cards: resultado.result.cards, truncated: fuente.length > 12000 };
}
