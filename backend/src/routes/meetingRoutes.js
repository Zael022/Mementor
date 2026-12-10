import { Router } from 'express';
import * as reuniones from '../controllers/meetingController.js';
import { requireAuth } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { meetingsQuerySchema, sessionNoteSchema } from '../validators/schemas.js';

// Fase 6: historial de reuniones (20) y apuntes por clase (15).
const router = Router();
const escribir = limiter({ name: 'apuntes-clase', windowMinutes: 1, max: 60 });

router.get('/video/status', requireAuth, reuniones.videoStatus);
router.get('/me/meetings', requireAuth, validateQuery(meetingsQuerySchema), reuniones.myMeetings);
router.get('/sessions/:sessionId/my-note', requireAuth, reuniones.myNote);
router.put('/sessions/:sessionId/my-note', requireAuth, escribir, validateBody(sessionNoteSchema), reuniones.saveMyNote);
router.delete('/sessions/:sessionId/my-note', requireAuth, escribir, reuniones.deleteMyNote);

export default router;
