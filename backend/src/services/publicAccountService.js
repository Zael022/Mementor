import { Op } from 'sequelize';
import { CatalogPreference, ConsentRecord, EmailVerification, GuardianConsent, User, sequelize } from '../models/index.js';
import { AppError, invalid } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';
import { createToken, hashPassword, hashToken } from '../utils/security.js';
import { recordAudit } from './auditService.js';
import { assertStrongPassword } from './authService.js';
import { POLICY_VERSIONS, acceptPolicies } from './consentService.js';
import { appUrl, sendMail } from './mailService.js';

// Cuentas públicas (Parte J1, ADR 0018). Un «aprendiz público» (rol learner) no pertenece a ninguna institución.
// La cuenta queda inactiva hasta confirmar el correo; de 13 a 17 años, además, necesita a una persona responsable.
// Con menos de 13 años no se crea ni se guarda nada.

const HORAS_ENLACE = 48;
const EDAD_MINIMA = 13;
const MAYORIA = 18;
const SEGUNDOS_MINIMOS = 3;
// Una cuenta personal nunca confirmada se borra después de estos días (no se guardan datos de quien no terminó).
const DIAS_SIN_CONFIRMAR = 7;
// Dominios de correo desechable más comunes (solo con BLOCK_DISPOSABLE_EMAILS=on).
const DESECHABLES = ['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com'];

const RESPUESTA = { message: 'Si los datos son correctos, te enviamos un correo para confirmar tu cuenta. Revisa también la carpeta de spam.' };

export function edadEn(fechaNacimiento, hoy = clock.now()) {
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00Z`);
  let edad = hoy.getUTCFullYear() - nacimiento.getUTCFullYear();
  const mes = hoy.getUTCMonth() - nacimiento.getUTCMonth();
  if (mes < 0 || (mes === 0 && hoy.getUTCDate() < nacimiento.getUTCDate())) edad -= 1;
  return edad;
}

async function enviarConfirmacion(user, transaction) {
  const { token, tokenHash } = createToken();
  await EmailVerification.create({ userId: user.id, tokenHash, expiresAt: new Date(clock.now().getTime() + HORAS_ENLACE * 3600000) }, { transaction });
  const enviar = () => sendMail({
    to: user.email,
    subject: 'Confirma tu cuenta de MENTOR IA',
    text: [
      `Hola, ${user.displayName}:`,
      '',
      `Para activar tu cuenta, abre este enlace (vence en ${HORAS_ENLACE} horas y sirve una sola vez):`,
      `${appUrl()}/confirmar-cuenta?token=${token}`,
      '',
      'Si no creaste esta cuenta, ignora este correo.',
    ].join('\n'),
  }).catch(() => {});
  if (transaction) transaction.afterCommit(enviar);
  else await enviar();
}

async function enviarResponsable(user, guardianEmail, transaction) {
  const { token, tokenHash } = createToken();
  await GuardianConsent.create({
    userId: user.id, guardianEmail, tokenHash, expiresAt: new Date(clock.now().getTime() + 7 * 24 * 3600000), policyVersion: POLICY_VERSIONS.privacy,
  }, { transaction });
  const enviar = () => sendMail({
    to: guardianEmail,
    subject: 'Autorización para una cuenta de MENTOR IA',
    text: [
      'Hola:',
      '',
      `${user.displayName} creó una cuenta en MENTOR IA, una plataforma educativa, e indicó que eres su persona responsable.`,
      'Como es menor de edad, necesita tu autorización para las funciones que la requieren, como guardar preferencias personales, matricularse y participar en los foros.',
      '',
      `Lee qué datos se guardan y autoriza aquí (el enlace vence en 7 días): ${appUrl()}/autorizar-responsable?token=${token}`,
      `Aviso de privacidad: ${appUrl()}/privacidad`,
      '',
      'Si no conoces a esta persona, ignora este correo: la cuenta seguirá sin poder matricularse.',
    ].join('\n'),
  }).catch(() => {});
  if (transaction) transaction.afterCommit(enviar);
  else await enviar();
}

// Registro abierto. Siempre responde lo mismo (exista o no el correo) para no revelar quién tiene cuenta.
export async function register(datos) {
  // Anti-bots sencillo: un campo oculto que las personas no llenan y un tiempo mínimo para llenar el formulario.
  const transcurrido = (clock.now().getTime() - Number(datos.startedAt)) / 1000;
  if (datos.website || !Number.isFinite(transcurrido) || transcurrido < SEGUNDOS_MINIMOS) return RESPUESTA;
  if (!datos.acceptTerms || !datos.acceptPrivacy) throw invalid('Debes aceptar los términos y el aviso de privacidad.');
  const edad = edadEn(datos.birthDate);
  if (edad < EDAD_MINIMA) throw invalid(`Para crear una cuenta por tu cuenta necesitas al menos ${EDAD_MINIMA} años. Pide a una persona adulta que te ayude o a tu centro educativo que te invite.`);
  if (edad > 120) throw invalid('Revisa la fecha de nacimiento.');
  const menor = edad < MAYORIA;
  const correo = datos.email.trim().toLowerCase();
  const responsable = menor ? String(datos.guardianEmail || '').trim().toLowerCase() : null;
  if (menor && !responsable) throw invalid('Como eres menor de edad, escribe el correo de tu persona responsable.');
  if (menor && responsable === correo) throw invalid('El correo de la persona responsable debe ser distinto al tuyo.');
  if (process.env.BLOCK_DISPOSABLE_EMAILS === 'on' && DESECHABLES.includes(correo.split('@')[1])) throw invalid('Usa un correo permanente: no se aceptan correos temporales.');
  assertStrongPassword(datos.password);

  if (await User.findOne({ where: { email: correo }, attributes: ['id'] })) return RESPUESTA;
  const passwordHash = await hashPassword(datos.password);
  try {
    await sequelize.transaction(async (transaction) => {
      const user = await User.create({
        email: correo, displayName: datos.displayName.trim(), role: 'learner', institutionId: null, status: 'invited', passwordHash,
        birthDate: datos.birthDate, guardianStatus: menor ? 'pending' : 'not_required', publicSignup: true,
      }, { transaction });
      await acceptPolicies(user.id, ['terms', 'privacy'], { transaction });
      await enviarConfirmacion(user, transaction);
      if (menor) await enviarResponsable(user, responsable, transaction);
      await recordAudit({ actor: user, action: 'user.public_signup', resourceType: 'user', resourceId: user.id, metadata: { minor: menor }, transaction });
    });
  } catch (error) {
    // Dos registros simultáneos con el mismo correo: la misma respuesta genérica.
    if (error.name !== 'SequelizeUniqueConstraintError') throw error;
  }
  return RESPUESTA;
}

// Confirmar el correo activa la cuenta. El enlace se consume una sola vez.
export async function verifyEmail({ token }) {
  const fallo = () => invalid('El enlace no es válido o ya venció. Pide otro desde «Reenviar confirmación».');
  return sequelize.transaction(async (transaction) => {
    const fila = await EmailVerification.findOne({ where: { tokenHash: hashToken(token) }, lock: transaction.LOCK.UPDATE, transaction });
    if (!fila) throw fallo();
    const ahora = clock.now();
    const [usado] = await EmailVerification.update({ usedAt: ahora }, { where: { id: fila.id, usedAt: null, expiresAt: { [Op.gt]: ahora } }, transaction });
    if (usado !== 1) throw fallo();
    const user = await User.findByPk(fila.userId, { lock: transaction.LOCK.UPDATE, transaction });
    if (!user || user.status === 'disabled' || user.anonymizedAt) throw fallo();
    await user.update({ status: 'active', emailVerifiedAt: ahora }, { transaction });
    await CatalogPreference.findOrCreate({ where: { userId: user.id }, defaults: { status: 'pending' }, transaction });
    await recordAudit({ actor: user, action: 'user.email_verified', resourceType: 'user', resourceId: user.id, transaction });
    return { verified: true, guardianPending: user.guardianStatus === 'pending' };
  });
}

// Reenvía la confirmación (respuesta genérica; solo para cuentas públicas sin confirmar).
export async function resendVerification({ email }) {
  const user = await User.findOne({ where: { email: email.trim().toLowerCase(), publicSignup: true, status: 'invited' } });
  if (user) await enviarConfirmacion(user);
  return RESPUESTA;
}

// La persona responsable autoriza la cuenta del menor. Queda registrado con la versión del aviso.
export async function approveGuardian({ token }) {
  const fallo = () => invalid('El enlace no es válido o ya venció. Pide a la persona menor que vuelva a enviar la solicitud.');
  return sequelize.transaction(async (transaction) => {
    const fila = await GuardianConsent.findOne({ where: { tokenHash: hashToken(token) }, lock: transaction.LOCK.UPDATE, transaction });
    if (!fila) throw fallo();
    const ahora = clock.now();
    const [aprobado] = await GuardianConsent.update({ approvedAt: ahora }, { where: { id: fila.id, approvedAt: null, expiresAt: { [Op.gt]: ahora } }, transaction });
    if (aprobado !== 1) throw fallo();
    const user = await User.findByPk(fila.userId, { lock: transaction.LOCK.UPDATE, transaction });
    if (!user || user.anonymizedAt) throw fallo();
    await user.update({ guardianStatus: 'approved' }, { transaction });
    await recordAudit({ actor: null, action: 'user.guardian_approved', resourceType: 'user', resourceId: user.id, metadata: { policyVersion: fila.policyVersion }, transaction });
    return { approved: true, displayName: user.displayName };
  });
}

// El menor puede pedir que se reenvíe la autorización (a la misma u otra persona responsable).
export async function resendGuardian(user, { guardianEmail }) {
  if (user.role !== 'learner' || !['pending', 'approved'].includes(user.guardianStatus)) throw invalid('Tu cuenta no necesita autorización.');
  const correo = guardianEmail.trim().toLowerCase();
  if (correo === user.email) throw invalid('El correo de la persona responsable debe ser distinto al tuyo.');
  await enviarResponsable(user, correo);
  return { sent: true };
}

// Regla para J2 y los foros: un menor sin autorización todavía no se matricula ni publica.
export function exigirCuentaHabilitada(user) {
  if (user.role !== 'learner') return;
  if (!user.emailVerifiedAt) throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Confirma tu correo para continuar.');
  if (user.guardianStatus === 'pending') throw new AppError(403, 'GUARDIAN_PENDING', 'Tu persona responsable todavía no autorizó tu cuenta.');
}

export function estadoCuenta(user) {
  return { emailVerified: Boolean(user.emailVerifiedAt), guardianStatus: user.guardianStatus ?? null, minor: user.birthDate ? edadEn(user.birthDate) < MAYORIA : false };
}

// Conservación: borra las cuentas personales que nunca confirmaron el correo.
export async function purgeUnverifiedSignups(ahora = clock.now()) {
  const limite = new Date(ahora.getTime() - DIAS_SIN_CONFIRMAR * 24 * 3600000);
  const viejas = await User.findAll({ where: { publicSignup: true, emailVerifiedAt: null, status: 'invited', createdAt: { [Op.lt]: limite } }, attributes: ['id'] });
  for (const { id } of viejas) {
    await sequelize.transaction(async (transaction) => {
      await ConsentRecord.destroy({ where: { userId: id }, transaction });
      await EmailVerification.destroy({ where: { userId: id }, transaction });
      await GuardianConsent.destroy({ where: { userId: id }, transaction });
      await User.destroy({ where: { id }, transaction });
      await recordAudit({ actor: null, action: 'user.public_signup_expired', resourceType: 'user', resourceId: id, transaction });
    });
  }
  return viejas.length;
}
