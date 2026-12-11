import { Op } from 'sequelize';
import { Announcement, Course, Institution, PasswordReset, User, sequelize } from '../models/index.js';
import { AppError, forbidden, notFound } from '../utils/AppError.js';
import { REVIEW_ROLES } from '../utils/reviewRoles.js';
import { reviewModeEnabled } from '../utils/reviewMode.js';
import { createToken } from '../utils/security.js';
import { recordAudit } from './auditService.js';
import { logout, startSession } from './authService.js';
import { POLICY_VERSIONS, acceptPolicies, pendingConsents } from './consentService.js';
import { buildSampleCourse } from './demoCourseService.js';
import { DEMO_ANNOUNCEMENT, DEMO_CLASSMATES, DEMO_COURSE } from './demoContent.js';
import { appUrl, isMailConfigured, sendMail } from './mailService.js';

// Cuentas de revisión: para que docentes evaluadores vean la plataforma con cada perfil.
// Cada persona revisora tiene un grupo de cuentas reales (una por rol) en su propia institución de revisión.
// Solo la cuenta principal (Docente, con el correo de la persona) tiene contraseña; las demás se abren con el menú.

const DIAS_INVITACION = 7;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Lee REVIEWER_EMAILS («correo1, correo2»): solo correos válidos y sin repetir.
export function parseReviewerEmails(valor) {
  return [...new Set(String(valor || '').split(/[,;\s]+/).map((correo) => correo.trim().toLowerCase()).filter((correo) => CORREO.test(correo)))];
}

// correo+slug@dominio: cada cuenta del grupo necesita un correo único; los avisos llegan al buzón de la persona.
const correoDelPerfil = (correo, slug) => {
  if (!slug) return correo;
  const [local, dominio] = correo.split('@');
  return `${local}+${slug}@${dominio}`;
};

// Invitación con enlace para crear la contraseña (usa la misma pantalla que «Restablecer contraseña»).
async function invitar(principal) {
  if (!isMailConfigured()) {
    console.warn(`Cuenta de revisión ${principal.email} creada sin correo de invitación: el SMTP no está configurado.`);
    return false;
  }
  const { token, tokenHash } = createToken();
  await PasswordReset.create({ userId: principal.id, tokenHash, expiresAt: new Date(Date.now() + DIAS_INVITACION * 24 * 3600000) });
  await sendMail({
    to: principal.email,
    subject: 'Tu acceso de revisión a MENTOR IA',
    actionLabel: 'Crear mi contraseña',
    text: [
      'Hola:',
      '',
      'Te dieron una cuenta de revisión en MENTOR IA, una plataforma educativa. Con ella puedes ver la plataforma como docente, estudiante, administración de institución, auditoría y aprendiz personal.',
      '',
      `Crea tu contraseña con este enlace (vence en ${DIAS_INVITACION} días):`,
      `${appUrl()}/restablecer?token=${token}`,
      '',
      `Después entra en ${appUrl()}/login con este correo. Para cambiar de perfil usa el menú «Ver como» de la barra lateral.`,
      'Si el enlace venció, usa «¿Olvidaste tu contraseña?» en la pantalla de inicio de sesión.',
    ].join('\n'),
  });
  return true;
}

// Crea o completa el grupo de una persona revisora. No toca cuentas reales que ya usen ese correo.
async function asegurarGrupo(correo) {
  let principal = await User.findOne({ where: { email: correo } });
  let institucionId = null;
  if (principal && principal.reviewerGroupId !== principal.id) {
    return { email: correo, status: 'skipped', reason: 'El correo ya pertenece a una cuenta que no es de revisión.' };
  }
  const nueva = !principal;
  const local = correo.split('@')[0];
  await sequelize.transaction(async (transaction) => {
    const [institucion] = await Institution.findOrCreate({
      where: { slug: `revision-${local}-${correo.split('@')[1].split('.')[0]}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 80) },
      defaults: { name: 'Institución de revisión', status: 'active' },
      transaction,
    });
    institucionId = institucion.id;
    for (const perfil of REVIEW_ROLES) {
      const email = correoDelPerfil(correo, perfil.slug);
      const institutionId = ['platform_admin', 'learner'].includes(perfil.role) ? null : institucion.id;
      const personal = perfil.role === 'learner' ? { emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1990-01-01' } : {};
      let cuenta = perfil.slug ? await User.findOne({ where: { email }, transaction }) : principal;
      if (cuenta && cuenta.reviewerGroupId && principal && cuenta.reviewerGroupId !== principal.id) continue;
      if (!cuenta) {
        cuenta = await User.create({
          email, role: perfil.role, institutionId, status: 'active', passwordHash: null,
          displayName: `${perfil.label} de revisión`, ...personal,
        }, { transaction });
        if (!perfil.slug) principal = cuenta;
        await cuenta.update({ reviewerGroupId: principal.id }, { transaction });
        await recordAudit({ actor: cuenta, action: 'review.account_created', resourceType: 'user', resourceId: cuenta.id, transaction });
      } else if (!cuenta.reviewerGroupId) {
        // Una cuenta con correo+perfil que no es de revisión no se toma.
        continue;
      }
    }
    // Perfiles que ya no se ofrecen (Admin. de plataforma de grupos anteriores) quedan desactivados.
    await User.update(
      { status: 'disabled' },
      { where: { reviewerGroupId: principal.id, role: { [Op.notIn]: REVIEW_ROLES.map((perfil) => perfil.role) }, status: 'active' }, transaction },
    );
  });
  const curso = await asegurarCurso(principal, institucionId, correo)
    .catch((error) => { console.error(`No se pudo armar el curso de ejemplo de ${correo}:`, error.message); return 'failed'; });
  const invitado = nueva ? await invitar(principal).catch((error) => { console.error('No se pudo enviar la invitación de revisión:', error.message); return false; }) : false;
  return { email: correo, status: nueva ? 'created' : 'ok', invited: invitado, course: curso };
}

// Curso de ejemplo del grupo (el mismo del modo de prueba): con él se prueban el tutor y los asistentes de IA
// como docente y como estudiante. Dos compañeros simulados (sin contraseña) dan actividad a la clase.
async function asegurarCurso(principal, institutionId, correo) {
  const actual = await Course.findOne({ where: { institutionId, code: DEMO_COURSE.code } });
  if (actual) {
    // El anuncio es lo último que se crea: si existe, el curso quedó completo.
    if (await Announcement.count({ where: { courseId: actual.id, title: DEMO_ANNOUNCEMENT.title } })) return 'ok';
    await actual.update({ status: 'archived', code: `${DEMO_COURSE.code}-${Date.now().toString(36)}`.slice(0, 40) });
  }
  const estudiante = await User.findOne({ where: { reviewerGroupId: principal.id, role: 'student' } });
  if (!estudiante) return 'skipped';
  const companeros = {};
  for (const { key, displayName } of DEMO_CLASSMATES) {
    const email = correoDelPerfil(correo, `companero-${key}`);
    const [cuenta] = await User.findOrCreate({
      where: { email },
      defaults: { email, role: 'student', institutionId, status: 'active', passwordHash: null, displayName: displayName.replace('(prueba)', '(ejemplo)') },
    });
    if (cuenta.institutionId !== institutionId || cuenta.role !== 'student') return 'skipped';
    companeros[key] = cuenta;
  }
  await buildSampleCourse({ docente: principal, estudiante, sofia: companeros.sofia, diego: companeros.diego });
  return 'created';
}

// Se corre al arrancar con REVIEWER_EMAILS; se puede repetir sin duplicar nada.
export async function ensureReviewerAccounts(emails) {
  if (!reviewModeEnabled()) throw forbidden('Las cuentas de revisión están desactivadas (REVIEW_MODE).');
  const resultados = [];
  for (const correo of emails) resultados.push(await asegurarGrupo(correo));
  return resultados;
}

// Cambia la sesión a la cuenta del mismo grupo con el rol pedido; la sesión anterior se cierra.
export async function switchReviewRole(user, session, role) {
  if (!reviewModeEnabled()) throw forbidden('El cambio de perfil está desactivado (REVIEW_MODE).');
  if (!REVIEW_ROLES.some((perfil) => perfil.role === role)) throw forbidden('Ese perfil no está disponible para las cuentas de revisión.');
  if (!user.reviewerGroupId) throw forbidden('Solo las cuentas de revisión pueden cambiar de perfil.');
  const destino = await User.findOne({
    where: { reviewerGroupId: user.reviewerGroupId, role, status: 'active' },
    include: [{ model: Institution, as: 'institution' }],
  });
  if (!destino) throw notFound('Esta cuenta de revisión no tiene ese perfil.');
  if (destino.institution && destino.institution.status !== 'active') throw new AppError(409, 'INSTITUTION_INACTIVE', 'La institución de revisión está desactivada.');
  // Es la misma persona: si ya aceptó los documentos vigentes, valen para todo su grupo.
  if (!(await pendingConsents(user.id)).length) await acceptPolicies(destino.id, Object.keys(POLICY_VERSIONS));
  await logout(session);
  return startSession(destino, { action: 'auth.review_switch' });
}
