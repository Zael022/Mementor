import { Op } from 'sequelize';
import { CatalogListing, CatalogPreference, Course, GuardianConsent, Institution } from '../models/index.js';
import { AppError, forbidden } from '../utils/AppError.js';
import { pageMeta } from '../utils/http.js';
import { edadEn, exigirCuentaHabilitada } from './publicAccountService.js';
import { POLICY_VERSIONS } from './consentService.js';

const AREAS = {
  technology: { label: 'tecnología', words: ['tecnologia', 'programacion', 'software', 'informatica', 'computacion', 'digital'] },
  languages: { label: 'idiomas', words: ['idioma', 'ingles', 'frances', 'portugues', 'aleman', 'lengua'] },
  art: { label: 'arte', words: ['arte', 'dibujo', 'musica', 'diseno', 'fotografia'] },
  business: { label: 'negocios', words: ['negocio', 'empresa', 'emprendimiento', 'finanzas', 'administracion', 'mercadeo'] },
  science: { label: 'ciencias', words: ['ciencia', 'matematica', 'fisica', 'quimica', 'biologia'] },
  health: { label: 'salud', words: ['salud', 'enfermeria', 'bienestar', 'nutricion'] },
  trades: { label: 'oficios', words: ['oficio', 'electricidad', 'carpinteria', 'mecanica', 'cocina'] },
};
const GOAL_WORDS = {
  work: ['trabajo', 'empleo', 'laboral', 'profesional'], business: ['emprender', 'emprendimiento', 'negocio', 'empresa'],
  education: ['colegio', 'universidad', 'academico', 'estudios'], exam: ['examen', 'prueba', 'evaluacion'],
  hobby: ['pasatiempo', 'aficion', 'recreativo'], other: [],
};
const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ensureLearner = (user) => { if (user.role !== 'learner') throw forbidden(); };
async function ensureEligible(user) {
  exigirCuentaHabilitada(user);
  if (user.birthDate && edadEn(user.birthDate) < 18) {
    const consent = await GuardianConsent.findOne({ where: { userId: user.id, policyVersion: POLICY_VERSIONS.privacy, approvedAt: { [Op.ne]: null } } });
    if (!consent) throw new AppError(403, 'GUARDIAN_POLICY_REQUIRED', 'Tu persona responsable debe autorizar la política de privacidad actual antes de usar estas preferencias. Puedes saltar el cuestionario.');
  }
}

export async function getCatalogPreferences(user) {
  ensureLearner(user);
  const row = await CatalogPreference.findByPk(user.id);
  return row ? { status: row.status, answers: row.answersJson } : { status: 'not_started', answers: null };
}

export async function saveCatalogPreferences(user, answers) {
  ensureLearner(user);
  await ensureEligible(user);
  const [row] = await CatalogPreference.findOrCreate({ where: { userId: user.id }, defaults: { status: 'completed', answersJson: answers } });
  await row.update({ status: 'completed', answersJson: answers });
  return { status: row.status, answers: row.answersJson };
}

export async function skipCatalogPreferences(user) {
  ensureLearner(user);
  const [row] = await CatalogPreference.findOrCreate({ where: { userId: user.id }, defaults: { status: 'skipped' } });
  await row.update({ status: 'skipped', answersJson: null });
  return { status: 'skipped', answers: null };
}

export async function recommendationsFor(user, { page = 1 } = {}) {
  ensureLearner(user);
  const preferences = await getCatalogPreferences(user);
  if (preferences.status !== 'completed' || !preferences.answers) return { data: [], reason: 'preferences_missing' };
  await ensureEligible(user);
  const answer = preferences.answers;
  // El catálogo todavía no registra atributos verificables de accesibilidad.
  if (answer.accessibility.length) return { data: [], reason: 'accessibility_unavailable' };
  const where = { status: 'published' };
  if (answer.modality !== 'any') where.modality = answer.modality;
  if (answer.language !== 'any') where.language = answer.language;
  if (answer.budget === 'free') where.priceAmount = 0;
  if (answer.budget === 'maximum') where[Op.or] = [{ priceAmount: 0 }, { currency: answer.budgetCurrency, priceAmount: { [Op.lte]: answer.budgetAmount } }];
  const listings = await CatalogListing.findAll({
    where,
    include: [
      { model: Course, as: 'course', required: true, where: { status: 'published', audience: 'public' }, attributes: ['id', 'title'] },
      { model: Institution, as: 'institution', required: true, where: { status: 'active' }, attributes: ['name'] },
    ],
    order: [['publishedAt', 'DESC'], ['id', 'DESC']],
  });
  const ranked = listings.map((listing) => {
    const text = normalize([listing.course.title, listing.summary, listing.description, listing.objectives, listing.targetAudience].join(' '));
    const words = new Set(text.split(/[^a-z0-9]+/).filter(Boolean));
    const matches = answer.interests.filter((area) => {
      if (area === 'other') return answer.otherInterest && text.includes(normalize(answer.otherInterest));
      return AREAS[area]?.words.some((word) => words.has(word) || words.has(`${word}s`) || words.has(`${word}es`));
    });
    const levelMatch = matches.some((area) => {
      const level = answer.levels.find((item) => item.area === area)?.level;
      return { beginner: 'beginner', basic: 'intermediate', experienced: 'advanced' }[level] === listing.level;
    });
    const reasons = matches.map((area) => area === 'other' ? `El contenido menciona ${answer.otherInterest}.` : `El contenido coincide con tu interés en ${AREAS[area].label}.`);
    const goalWord = GOAL_WORDS[answer.goal]?.find((word) => words.has(word) || words.has(`${word}s`) || words.has(`${word}es`));
    if (goalWord) reasons.push(`La ficha menciona «${goalWord}», relacionado con tu meta.`);
    if (levelMatch) reasons.push('El nivel publicado coincide con tu experiencia indicada.');
    if (Number(listing.priceAmount) === 0) reasons.push('El curso es gratuito.');
    return {
      score: matches.length * 10 + (goalWord ? 2 : 0) + Number(levelMatch), matches: matches.length,
      item: { id: listing.id, courseId: listing.courseId, title: listing.course.title, summary: listing.summary,
        institution: listing.institution.name, modality: listing.modality, language: listing.language,
        level: listing.level, priceAmount: Number(listing.priceAmount), currency: listing.currency, reasons },
    };
  }).filter((row) => row.matches > 0);
  ranked.sort((a, b) => b.score - a.score);
  const limit = 12;
  return { data: ranked.slice((page - 1) * limit, page * limit).map((row) => row.item), meta: pageMeta({ page, limit }, ranked.length), reason: ranked.length ? null : 'no_matches',
    limitations: ['La meta se compara solo con palabras de la ficha. El catálogo aún no permite contrastar horarios, ubicación, certificados ni características de accesibilidad.'] };
}
