import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { requireAuth } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import {
  activateSchema, confirmEmailSchema, demoLoginSchema, reviewSwitchSchema, forgotPasswordSchema, guardianResendSchema, loginSchema, publicRegisterSchema, resendVerificationSchema, resetPasswordSchema, tokenSchema,
} from '../validators/schemas.js';

// Organiza las rutas de sesión, activación de cuentas y recuperación de contraseña.
const router = Router();
const loginLimiter = limiter({ name: 'login', windowMinutes: 15, max: 20 });
// Además del límite por IP, un tope por correo: evita llenar el buzón de alguien con enlaces de recuperación.
const recoveryPerEmail = limiter({ name: 'recovery-email', windowMinutes: 60, max: 5, key: (req) => String(req.body.email || '').toLowerCase() });

router.post('/login', loginLimiter, validateBody(loginSchema), auth.login);
// Acceso rápido de prueba: con DEMO_MODE apagado responde «no habilitado» y el POST da 404.
router.get('/demo', auth.demoInfo);
router.post('/demo', loginLimiter, validateBody(demoLoginSchema), auth.demoLogin);
router.post('/activate', loginLimiter, validateBody(activateSchema), auth.activate);
router.post('/password/forgot', loginLimiter, validateBody(forgotPasswordSchema), recoveryPerEmail, auth.forgotPassword);
router.post('/password/reset', loginLimiter, validateBody(resetPasswordSchema), auth.resetPassword);
router.post('/email/confirm', loginLimiter, validateBody(confirmEmailSchema), auth.confirmEmail);
// Parte J1: registro abierto (aprendiz público), confirmación del correo y persona responsable.
const registros = limiter({ name: 'registro-publico', windowMinutes: 60, max: Number(process.env.PUBLIC_SIGNUPS_PER_HOUR ?? 5), testMax: process.env.PUBLIC_SIGNUP_TEST_MAX });
router.post('/register', registros, validateBody(publicRegisterSchema), auth.register);
router.post('/register/verify', loginLimiter, validateBody(tokenSchema), auth.verifyAccount);
router.post('/register/resend', loginLimiter, validateBody(resendVerificationSchema), recoveryPerEmail, auth.resendVerification);
router.post('/guardian/approve', loginLimiter, validateBody(tokenSchema), auth.approveGuardian);
router.post('/guardian/resend', requireAuth, loginLimiter, validateBody(guardianResendSchema), auth.resendGuardian);
router.post('/logout', requireAuth, auth.logout);
// Cuentas de revisión: cambiar al perfil de otro rol del mismo grupo.
router.post('/review/switch', requireAuth, loginLimiter, validateBody(reviewSwitchSchema), auth.reviewSwitch);
router.get('/me', requireAuth, auth.me);
router.get('/csrf', auth.csrf);
export default router;
