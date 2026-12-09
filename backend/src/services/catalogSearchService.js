import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Op } from 'sequelize';
import {
  CatalogAiSearch, CatalogListing, CatalogSearchCache, CatalogSearchMiss, Course, Enrollment, Institution, User,
} from '../models/index.js';
import { CATALOG_SEARCH_PROMPT } from '../prompts/index.js';
import { clock } from '../utils/clock.js';
import { invalid } from '../utils/AppError.js';
import { assertAiConfigured, completeWithProvider } from './aiProvider.js';
import { parseJson } from './agents/agentRunner.js';

// Búsqueda inteligente del catálogo (Parte J4, ADR 0018). Técnica híbrida que no inventa nada:
// 1) la IA (nivel rápido) convierte la consulta en palabras clave y filtros; no ve ni produce cursos;
// 2) la búsqueda real se hace en la base, sobre las fichas publicadas, con un puntaje por coincidencias;
// 3) la IA explica cada resultado con una frase que solo puede usar la ficha; si inventa algo, se descarta.
// Sin IA (o sin cuenta personal) funciona la búsqueda por texto. La consulta no se guarda asociada a la persona.

const LIMITE_DIARIO = () => Number(process.env.CATALOG_AI_SEARCH_DAILY_LIMIT || 20);
const HORAS_CACHE = 24;
const MAX_RESULTADOS = 20;
const MAX_EXPLICADOS = 6;
const VERSION = `${CATALOG_SEARCH_PROMPT.id}@${CATALOG_SEARCH_PROMPT.version}`;

const VACIAS = new Set(['para', 'con', 'sin', 'los', 'las', 'del', 'una', 'uno', 'unos', 'unas', 'que', 'por', 'como', 'sobre', 'curso', 'cursos', 'quiero', 'aprender', 'busco', 'algo', 'mas', 'muy', 'este', 'esta', 'the', 'and', 'for']);
// Afirmaciones que una explicación no puede hacer si la ficha no las dice.
const AFIRMACIONES = ['certific', 'titulo', 'diploma', 'garantiz', 'empleo', 'trabajo', 'oficial', 'acredit', 'beca', 'gratis', 'gratuit', 'descuento', 'semana', 'mes', 'hora'];

export const normalizar = (texto) => String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9ñ]+/g, ' ').trim().replace(/\s+/g, ' ');
const palabras = (texto) => [...new Set(normalizar(texto).split(' ').filter((palabra) => palabra.length >= 3 && !VACIAS.has(palabra)))];
const sha = (texto) => createHash('sha256').update(texto).digest('hex');

const esquemaConsulta = z.object({
  keywords: z.array(z.string().max(40)).max(6).default([]),
  synonyms: z.array(z.string().max(40)).max(8).default([]),
  filters: z.object({
    level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    modality: z.enum(['virtual', 'in_person', 'hybrid']).optional(),
    price: z.enum(['free', 'paid']).optional(),
    language: z.enum(['es', 'en']).optional(),
  }).partial().default({}),
});
const esquemaExplicaciones = z.object({ explanations: z.array(z.object({ id: z.number().int(), text: z.string().max(400) })).max(MAX_EXPLICADOS) });

// ---------- Catálogo y puntaje ----------

async function catalogoPublicado() {
  const fichas = await CatalogListing.findAll({
    where: { status: 'published' },
    include: [
      { model: Course, as: 'course', required: true, where: { status: 'published', audience: 'public' }, attributes: ['id', 'title'] },
      { model: Institution, as: 'institution', required: true, where: { status: 'active' }, attributes: ['id', 'name'] },
    ],
    order: [['publishedAt', 'DESC'], ['id', 'DESC']], limit: 500,
  });
  // Huella del catálogo: si una ficha cambia, la caché deja de servir.
  const huella = sha(fichas.map((ficha) => `${ficha.id}:${new Date(ficha.updatedAt).getTime()}`).join('|'));
  return { fichas, huella };
}

const textoFicha = (ficha) => normalizar([ficha.course.title, ficha.summary, ficha.description, ficha.objectives, ficha.targetAudience, ficha.requirements, ficha.institution.name].join(' '));

// Cuántas veces y dónde aparecen los términos: el título pesa más que la descripción.
export function puntuar(ficha, terminos) {
  const campos = [
    [normalizar(ficha.course.title), 3], [normalizar(ficha.summary), 2],
    [normalizar([ficha.objectives, ficha.targetAudience, ficha.description].join(' ')), 1], [normalizar(ficha.institution.name), 1],
  ];
  let puntaje = 0;
  const coincidencias = [];
  for (const termino of terminos) {
    const peso = Math.max(0, ...campos.map(([texto, valor]) => (texto.includes(termino) ? valor : 0)));
    if (peso > 0) { puntaje += peso; coincidencias.push(termino); }
  }
  return { puntaje, coincidencias };
}

function cumpleFiltros(ficha, filtros) {
  if (filtros.level && ficha.level !== filtros.level) return false;
  if (filtros.modality && ficha.modality !== filtros.modality) return false;
  if (filtros.language && ficha.language !== filtros.language) return false;
  if (filtros.price === 'free' && Number(ficha.priceAmount) > 0) return false;
  if (filtros.price === 'paid' && !(Number(ficha.priceAmount) > 0)) return false;
  return true;
}

const tarjeta = (ficha) => ({
  id: ficha.id, courseId: ficha.courseId, title: ficha.course.title, summary: ficha.summary, institution: ficha.institution.name,
  modality: ficha.modality, level: ficha.level, language: ficha.language, selfPaced: ficha.selfPaced, startDate: ficha.startDate,
  durationHours: ficha.durationHours, priceAmount: Number(ficha.priceAmount), currency: ficha.currency,
});

// ---------- Explicaciones verificadas ----------

// Una explicación solo se acepta si todo lo que afirma está en la ficha (o en la consulta).
export function explicacionValida(texto, ficha, consulta = '') {
  const limpio = String(texto || '').trim();
  if (!limpio || limpio.length > 220) return false;
  const fuente = `${textoFicha(ficha)} ${normalizar(ficha.level)} ${normalizar(ficha.modality)} ${normalizar(consulta)}`;
  const normal = normalizar(limpio);
  // Números (horas, precios, fechas) que no estén en la ficha.
  for (const numero of normal.match(/\d+/g) || []) if (!fuente.includes(numero)) return false;
  // Afirmaciones sensibles (certificados, empleo, precio) que la ficha no hace.
  for (const raiz of AFIRMACIONES) if (normal.includes(raiz) && !fuente.includes(raiz)) return false;
  // Nombres propios (palabras con mayúscula que no inician la frase) que no salen de la ficha.
  const nombres = limpio.split(/\s+/).slice(1).filter((palabra) => /^[A-ZÁÉÍÓÚÑ][\wáéíóúñ]{2,}/.test(palabra));
  for (const nombre of nombres) if (!fuente.includes(normalizar(nombre))) return false;
  return true;
}

const explicacionFija = (coincidencias) => (coincidencias.length ? `Coincide con: ${coincidencias.slice(0, 4).join(', ')}.` : null);

// ---------- IA: disponibilidad, límite y caché ----------

async function estadoIa(user) {
  if (user?.role !== 'learner') return 'login';
  try { assertAiConfigured({ tier: 'rapido' }); } catch { return 'not_configured'; }
  const desde = new Date(clock.now().getTime() - 24 * 3600000);
  const usadas = await CatalogAiSearch.count({ where: { userId: user.id, cacheHit: false, createdAt: { [Op.gte]: desde } } });
  return usadas >= LIMITE_DIARIO() ? 'limit' : 'available';
}

async function leerCache(llave) {
  const fila = await CatalogSearchCache.findOne({ where: { cacheKey: llave, expiresAt: { [Op.gt]: clock.now() } } });
  if (!fila) return null;
  try { return JSON.parse(fila.resultJson); } catch { return null; }
}

async function escribirCache(llave, resultado) {
  await CatalogSearchCache.upsert({ cacheKey: llave, resultJson: JSON.stringify(resultado), expiresAt: new Date(clock.now().getTime() + HORAS_CACHE * 3600000) });
}

async function entenderConsulta(consulta) {
  const respuesta = await completeWithProvider({
    tier: 'rapido', maxTokens: 300, timeoutMs: 15000,
    system: CATALOG_SEARCH_PROMPT.text.understand,
    messages: [{ role: 'user', content: `Consulta: «${consulta.slice(0, 200)}»` }],
  });
  return parseJson(respuesta.text, esquemaConsulta);
}

async function explicar(consulta, encontrados) {
  if (!encontrados.length) return new Map();
  const fichas = encontrados.slice(0, MAX_EXPLICADOS).map(({ ficha }, indice) => ({
    id: indice, titulo: ficha.course.title, resumen: ficha.summary, objetivos: ficha.objectives, para: ficha.targetAudience,
    nivel: ficha.level, modalidad: ficha.modality,
  }));
  try {
    const respuesta = await completeWithProvider({
      tier: 'rapido', maxTokens: 700, timeoutMs: 20000,
      system: CATALOG_SEARCH_PROMPT.text.explain,
      messages: [{ role: 'user', content: JSON.stringify({ consulta: consulta.slice(0, 200), cursos: fichas }) }],
    });
    const datos = parseJson(respuesta.text, esquemaExplicaciones);
    const mapa = new Map();
    for (const item of datos?.explanations || []) {
      const elegido = encontrados[item.id];
      if (elegido && explicacionValida(item.text, elegido.ficha, consulta)) mapa.set(elegido.ficha.id, item.text.trim());
    }
    return mapa;
  } catch {
    return new Map(); // Si la explicación falla, quedan las explicaciones fijas.
  }
}

// Conteo agregado de lo que se buscó sin resultados (sin persona), para mejorar el catálogo.
async function registrarSinResultados(consulta) {
  const termino = normalizar(consulta).slice(0, 100);
  if (termino.length < 3) return;
  const [fila, creada] = await CatalogSearchMiss.findOrCreate({ where: { term: termino }, defaults: { term: termino, count: 1, lastSeenAt: clock.now() } });
  if (!creada) await fila.update({ count: fila.count + 1, lastSeenAt: clock.now() });
}

// ---------- Búsqueda ----------

export async function search(user, { q, level, modality, price, language } = {}) {
  const consulta = String(q || '').trim();
  if (consulta.length < 2) throw invalid('Escribe al menos dos letras para buscar.');
  const explicitos = Object.fromEntries(Object.entries({ level, modality, price, language }).filter(([, valor]) => valor));
  const { fichas, huella } = await catalogoPublicado();
  let ia = await estadoIa(user);
  let entendida = null;

  if (ia === 'available') {
    const llave = sha(JSON.stringify([VERSION, normalizar(consulta), explicitos, huella]));
    const guardado = await leerCache(llave);
    if (guardado) {
      await CatalogAiSearch.create({ userId: user.id, cacheHit: true });
      return { ...guardado, ai: { ...guardado.ai, cached: true } };
    }
    try {
      entendida = await entenderConsulta(consulta);
      await CatalogAiSearch.create({ userId: user.id, cacheHit: false });
      if (!entendida) ia = 'unavailable';
    } catch {
      ia = 'unavailable';
    }
    const resultado = await armar(consulta, fichas, explicitos, entendida, ia);
    if (ia === 'available') await escribirCache(llave, resultado);
    return resultado;
  }
  return armar(consulta, fichas, explicitos, null, ia);
}

async function armar(consulta, fichas, explicitos, entendida, ia) {
  // Los filtros que la persona elige mandan; los sugeridos por la IA solo completan los que faltan.
  const sugeridos = entendida?.filters ?? {};
  const filtros = { ...sugeridos, ...explicitos };
  const terminos = [...new Set([...palabras(consulta), ...(entendida ? [...entendida.keywords, ...entendida.synonyms].flatMap(palabras) : [])])];
  const encontrados = fichas
    .filter((ficha) => cumpleFiltros(ficha, filtros))
    .map((ficha) => ({ ficha, ...puntuar(ficha, terminos) }))
    .filter((item) => item.puntaje > 0)
    .sort((a, b) => b.puntaje - a.puntaje || b.ficha.id - a.ficha.id)
    .slice(0, MAX_RESULTADOS);

  const explicaciones = ia === 'available' && entendida ? await explicar(consulta, encontrados) : new Map();
  if (!encontrados.length) await registrarSinResultados(consulta);
  return {
    query: consulta,
    results: encontrados.map(({ ficha, coincidencias }) => ({
      ...tarjeta(ficha),
      explanation: explicaciones.get(ficha.id) ?? explicacionFija(coincidencias),
      explanationSource: explicaciones.has(ficha.id) ? 'ai' : 'match',
    })),
    ai: {
      used: ia === 'available' && Boolean(entendida), status: ia, cached: false,
      keywords: entendida ? entendida.keywords : [],
      suggestedFilters: Object.fromEntries(Object.entries(sugeridos).filter(([clave]) => !explicitos[clave])),
    },
    // Sin buenos resultados se dice claramente y se sugiere ampliar.
    hint: encontrados.length ? null : (Object.keys(filtros).length
      ? 'No encontramos cursos con esos filtros. Prueba quitando alguno o con otras palabras.'
      : 'No encontramos cursos para esa búsqueda. Prueba con otras palabras o revisa el catálogo completo.'),
  };
}

// ---------- Intereses y recomendaciones ----------

const leerIntereses = (user) => { try { const lista = JSON.parse(user.learningInterests || '[]'); return Array.isArray(lista) ? lista : []; } catch { return []; } };

export async function getInterests(user) {
  const fila = await User.findByPk(user.id, { attributes: ['id', 'learningInterests'] });
  return { interests: leerIntereses(fila) };
}

export async function setInterests(user, intereses) {
  const limpios = [...new Set(intereses.map((tema) => tema.trim()).filter(Boolean))].slice(0, 10);
  await User.update({ learningInterests: limpios.length ? JSON.stringify(limpios) : null }, { where: { id: user.id } });
  return { interests: limpios };
}

// Recomendaciones del inicio: según sus intereses y los cursos que tomó. Siempre con el porqué.
export async function recommendations(user) {
  const fila = await User.findByPk(user.id, { attributes: ['id', 'learningInterests'] });
  const intereses = leerIntereses(fila);
  const matriculas = await Enrollment.findAll({ where: { studentId: user.id, source: 'catalog' }, attributes: ['courseId', 'status'] });
  const tomados = matriculas.map((matricula) => Number(matricula.courseId));
  const activos = new Set(matriculas.filter((matricula) => matricula.status === 'active').map((matricula) => Number(matricula.courseId)));
  const cursosTomados = tomados.length ? await Course.findAll({ where: { id: tomados }, attributes: ['id', 'title'] }) : [];
  if (!intereses.length && !cursosTomados.length) return { results: [], needsInterests: true };

  const { fichas } = await catalogoPublicado();
  const propuestas = [];
  for (const ficha of fichas) {
    if (activos.has(Number(ficha.courseId)) || tomados.includes(Number(ficha.courseId))) continue;
    let mejor = null;
    for (const interes of intereses) {
      const { puntaje } = puntuar(ficha, palabras(interes));
      if (puntaje > 0 && (!mejor || puntaje * 2 > mejor.puntaje)) mejor = { puntaje: puntaje * 2, reason: `Porque te interesa «${interes}».` };
    }
    for (const curso of cursosTomados) {
      const { puntaje } = puntuar(ficha, palabras(curso.title));
      if (puntaje > 0 && (!mejor || puntaje > mejor.puntaje)) mejor = { puntaje, reason: `Porque tomaste «${curso.title}».` };
    }
    if (mejor) propuestas.push({ ...tarjeta(ficha), reason: mejor.reason, puntaje: mejor.puntaje });
  }
  propuestas.sort((a, b) => b.puntaje - a.puntaje || b.id - a.id);
  return { results: propuestas.slice(0, 6).map((propuesta) => { const copia = { ...propuesta }; delete copia.puntaje; return copia; }), needsInterests: !intereses.length };
}

// Fase 5a (25): cursos publicados del catálogo que tratan un tema, para que la ruta solo recomiende cursos reales.
// Prefiere el idioma y el nivel de la persona sin descartar el resto.
export async function cursosParaTema(tema, { language = null, level = null, limite = 6 } = {}) {
  const terminos = palabras(tema);
  if (!terminos.length) return [];
  const { fichas } = await catalogoPublicado();
  return fichas
    .map((ficha) => ({ ficha, puntaje: puntuar(ficha, terminos).puntaje + (language && ficha.language === language ? 0.5 : 0) + (level && ficha.level === level ? 0.5 : 0) }))
    .filter(({ puntaje }) => puntaje >= 1)
    .sort((a, b) => b.puntaje - a.puntaje || b.ficha.id - a.ficha.id)
    .slice(0, limite)
    .map(({ ficha }) => tarjeta(ficha));
}

// ---------- Plataforma y conservación ----------

export async function searchMisses() {
  const filas = await CatalogSearchMiss.findAll({ order: [['count', 'DESC'], ['lastSeenAt', 'DESC']], limit: 50 });
  return filas.map((fila) => ({ term: fila.term, count: fila.count, lastSeenAt: fila.lastSeenAt }));
}

export async function purgeSearchData(momento = clock.now()) {
  const cache = await CatalogSearchCache.destroy({ where: { expiresAt: { [Op.lte]: momento } } });
  // El uso de IA solo se necesita para el límite diario: se borra a los 7 días.
  const uso = await CatalogAiSearch.destroy({ where: { createdAt: { [Op.lt]: new Date(momento.getTime() - 7 * 24 * 3600000) } } });
  return { cache, uso };
}
