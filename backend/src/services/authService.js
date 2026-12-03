import { Op } from 'sequelize';
import { User, UserSession, Institution, sequelize } from '../models/index.js';
import { AppError, invalid, unauthenticated } from '../utils/AppError.js';
import { jwtHours, signSessionToken, verifySessionToken } from '../utils/jwt.js';
import { createToken, hashPassword, hashToken, needsRehash, verifyDummyPassword, verifyPassword } from '../utils/security.js';
import { recordAudit } from './auditService.js';
import { acceptPolicies } from './consentService.js';
import { demoEnabled } from '../utils/demo.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

// Devuelve solo los datos públicos del usuario.
export function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    institutionId: user.institutionId,
    institutionName: user.institution?.name ?? null,
    avatarUrl: avatarUrl(user),
    // Cuenta de prueba: el frontend abre solo el recorrido guiado la primera vez.
    isDemo: Boolean(user.isDemo),
    // Parte J1: estado de una cuenta pública (aprendiz). La fecha de nacimiento no sale del servidor.
    ...(user.role === 'learner' ? { account: { emailVerified: Boolean(user.emailVerifiedAt), guardianStatus: user.guardianStatus ?? null } } : {}),
  };
}

// Dirección de la foto; la fecha en la consulta obliga al navegador a pedir la nueva tras un cambio.
export function avatarUrl(user) {
  return user.avatarFile ? `/api/v1/users/${user.id}/avatar?v=${new Date(user.avatarUpdatedAt || 0).getTime()}` : null;
}

// Busca la sesión a partir del JWT de la cookie: primero valida firma y vencimiento,
// luego confirma que la sesión no se haya cerrado (así el cierre de sesión revoca el token).
export async function findSession(token) {
  const payload = verifySessionToken(token);
  if (!payload?.sid || !payload.sub) return null;
  const session = await UserSession.findOne({
    where: { tokenHash: hashToken(payload.sid), revokedAt: null, expiresAt: { [Op.gt]: new Date() } },
    include: [{ model: User, as: 'user', include: [{ model: Institution, as: 'institution' }] }],
  });
  if (!session || String(session.userId) !== payload.sub || session.user.status !== 'active') return null;
  // Con el modo de prueba apagado, las sesiones de cuentas de prueba dejan de valer.
  if (session.user.isDemo && !demoEnabled()) return null;
  if (session.user.institution && session.user.institution.status !== 'active') return null;
  return { session, user: session.user };
}

// Valida las credenciales y crea una sesión nueva.
export async function login({ email, password }) {
  const user = await User.findOne({ where: { email }, include: [{ model: Institution, as: 'institution' }] });
  const genericError = unauthenticated('Correo o contraseña incorrectos.');

  // Las cuentas de prueba solo entran con DEMO_MODE encendido; si no, se tratan como inexistentes.
  if (!user || user.status !== 'active' || !user.passwordHash || (user.isDemo && !demoEnabled())) {
    await verifyDummyPassword(password);
    throw genericError;
  }
  if (user.institution && user.institution.status !== 'active') throw genericError;
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(429, 'RATE_LIMITED', 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  const upgradedHash = valid && needsRehash(user.passwordHash) && Buffer.byteLength(password, 'utf8') <= 72 ? await hashPassword(password) : null;
  const result = await sequelize.transaction(async (transaction) => {
    const current = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!current || current.status !== 'active' || current.passwordHash !== user.passwordHash) return { error: genericError };
    if (current.lockedUntil && current.lockedUntil > new Date()) return { error: new AppError(429, 'RATE_LIMITED', 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.') };
    if (!valid) {
      const failed = current.failedLoginCount + 1;
      const lockedUntil = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000) : null;
      await current.update({ failedLoginCount: lockedUntil ? 0 : failed, lockedUntil }, { transaction });
      return { error: genericError };
    }
    current.institution = user.institution;
    return { session: await startSession(current, { changes: upgradedHash ? { passwordHash: upgradedHash } : {}, transaction }) };
  });
  if (result.error) throw result.error;
  return result.session;
}

// Crea la sesión (cookie JWT + token CSRF) de una persona ya verificada.
export async function startSession(user, { changes = {}, action = 'auth.login', transaction: outerTransaction } = {}) {
  // La sesión guarda solo el hash de su identificador; el JWT lo lleva firmado.
  const { token: sessionId, tokenHash } = createToken();
  const csrf = createToken().token;
  const expiresAt = new Date(Date.now() + jwtHours() * 3600000);
  const save = async (transaction) => {
    await user.update({ failedLoginCount: 0, lockedUntil: null, ...changes }, { transaction });
    await UserSession.create({ userId: user.id, tokenHash, csrfToken: csrf, expiresAt }, { transaction });
    await recordAudit({ actor: user, action, resourceType: 'user', resourceId: user.id, transaction });
  };
  if (outerTransaction) await save(outerTransaction);
  else await sequelize.transaction(save);
  const token = signSessionToken({ userId: user.id, role: user.role, sessionId });
  return { token, csrfToken: csrf, expiresAt, user: publicUser(user) };
}

// Confirma la contraseña actual antes de un cambio sensible; aplica el mismo bloqueo que el inicio de sesión.
export async function confirmPassword(userId, password) {
  const user = await User.findByPk(userId);
  if (!user?.passwordHash) throw unauthenticated();
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(429, 'RATE_LIMITED', 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.');
  }
  const valid = await verifyPassword(String(password || ''), user.passwordHash);
  const result = await sequelize.transaction(async (transaction) => {
    const current = await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!current?.passwordHash || current.passwordHash !== user.passwordHash) return { error: unauthenticated() };
    if (current.lockedUntil && current.lockedUntil > new Date()) return { error: new AppError(429, 'RATE_LIMITED', 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.') };
    if (!valid) {
      const failed = current.failedLoginCount + 1;
      const lockedUntil = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000) : null;
      await current.update({ failedLoginCount: lockedUntil ? 0 : failed, lockedUntil }, { transaction });
      return { error: invalid('La contraseña actual no es correcta.', [{ field: 'currentPassword', message: 'La contraseña actual no es correcta.' }]) };
    }
    if (current.failedLoginCount) await current.update({ failedLoginCount: 0 }, { transaction });
    return { user: current };
  });
  if (result.error) throw result.error;
  return result.user;
}

// Cierra la sesión actual.
export async function logout(session) {
  await session.update({ revokedAt: new Date() });
}

// Exige contraseñas con longitud y variedad mínimas.
export function assertStrongPassword(password) {
  if (typeof password === 'string' && Buffer.byteLength(password, 'utf8') > 72) {
    throw invalid('La contraseña no puede superar 72 bytes en UTF-8.');
  }
  const ok = typeof password === 'string' && password.length >= 10 && password.length <= 200
    && /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
  if (!ok) throw invalid('La contraseña debe tener al menos 10 caracteres e incluir letras y números.');
}

// Activa una cuenta invitada con la contraseña elegida y la aceptación explícita de términos y privacidad.
export async function activateAccount({ token, password }) {
  assertStrongPassword(password);
  const passwordHash = await hashPassword(password);
  const tokenHash = hashToken(token);
  const failure = () => invalid('El enlace de invitación no es válido o ya venció.');
  // Activación atómica: la fila se actualiza solo si sigue invitada con ese token vigente; dos envíos simultáneos
  // no pueden fijar contraseñas distintas.
  return sequelize.transaction(async (transaction) => {
    const now = new Date();
    const user = await User.findOne({ where: { invitationTokenHash: tokenHash }, lock: transaction.LOCK.UPDATE, transaction });
    if (!user) throw failure();
    const [activated] = await User.update(
      { passwordHash, status: 'active', invitationTokenHash: null, invitationExpiresAt: null },
      { where: { id: user.id, invitationTokenHash: tokenHash, status: 'invited', invitationExpiresAt: { [Op.gt]: now } }, transaction },
    );
    if (activated !== 1) throw failure();
    await acceptPolicies(user.id, ['terms', 'privacy'], { transaction });
    await recordAudit({ actor: user, action: 'user.activated', resourceType: 'user', resourceId: user.id, transaction });
    return { email: user.email };
  });
}
