import { Router } from 'express';
import * as liveClass from '../controllers/liveClassController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { chatAttendSchema, chatMessageSchema, guestJoinSchema } from '../validators/schemas.js';

// Clases en vivo: enlace de invitados (personal docente), entrada pública por enlace y chat de la clase.
const router = Router();
const staff = requireRole('institution_admin', 'teacher');
const enlacePublico = limiter({ name: 'guest-invitation', windowMinutes: 1, max: 30 });
const entradaInvitado = limiter({ name: 'guest-join', windowMinutes: 10, max: 15 });
const escribir = limiter({ name: 'class-chat', windowMinutes: 1, max: 20 });
// El chat se consulta seguido mientras dura la clase.
const leerChat = limiter({ name: 'class-chat-read', windowMinutes: 1, max: 120 });

router.get('/sessions/:sessionId/guest-link', staff, liveClass.getGuestLink);
router.post('/sessions/:sessionId/guest-link', staff, liveClass.renewGuestLink);
router.delete('/sessions/:sessionId/guest-link', staff, liveClass.disableGuestLink);
router.delete('/sessions/:sessionId/guests/:guestId', staff, liveClass.removeGuest);

router.get('/sessions/:sessionId/chat', requireAuth, leerChat, liveClass.listChat);
router.post('/sessions/:sessionId/chat', requireAuth, escribir, validateBody(chatMessageSchema), liveClass.postChat);
router.post('/sessions/:sessionId/chat/attended', staff, validateBody(chatAttendSchema), liveClass.attendChat);

// Rutas de la persona invitada: no usan sesión, sino el acceso propio que recibe al entrar (cabecera «x-invitado»).
router.get('/guest-invitations/:token', enlacePublico, liveClass.guestInvitation);
router.post('/guest-invitations/:token/join', entradaInvitado, validateBody(guestJoinSchema), liveClass.joinAsGuest);
router.get('/guest-access/chat', leerChat, liveClass.listGuestChat);
router.post('/guest-access/chat', escribir, validateBody(chatMessageSchema), liveClass.postGuestChat);

export default router;
