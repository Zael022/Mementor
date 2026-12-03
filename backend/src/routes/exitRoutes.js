import { Router } from 'express';
import * as exits from '../controllers/exitController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import {
  attemptBeatSchema, attemptDraftSchema, exitConfigSchema, exitEventSchema, exitExemptionSchema, exitJustificationSchema, exitReasonSchema, reopenAttemptSchema,
} from '../validators/schemas.js';

// Parte H. El estudiante solo informa eventos de sus propios intentos; el docente configura y revisa.
const router = Router();
const docente = requireRole('teacher');
const estudiante = requireRole('student', 'learner'); // Parte J2b: también el aprendiz en su curso público
const eventos = limiter({ name: 'salidas-examen', windowMinutes: 1, max: 30, key: (req) => req.user?.id ?? req.ip });

router.put('/assessments/:assessmentId/exit-control', docente, validateBody(exitConfigSchema), exits.updateConfig);
router.get('/assessments/:assessmentId/exit-exemptions', docente, exits.exemptions);
router.put('/assessments/:assessmentId/exit-exemptions/:studentId', docente, validateBody(exitExemptionSchema), exits.setExemption);
router.delete('/assessments/:assessmentId/exit-exemptions/:studentId', docente, exits.removeExemption);
router.get('/assessments/:assessmentId/exit-report', docente, exits.report);
router.post('/attempt-exits/:exitId/void', docente, validateBody(exitReasonSchema), exits.voidExit);
router.post('/attempts/:attemptId/reopen', docente, validateBody(reopenAttemptSchema), exits.reopen);
router.post('/attempts/:attemptId/exits/confirm', docente, validateBody(exitReasonSchema), exits.confirm);

router.get('/attempts/:attemptId/state', estudiante, exits.state);
router.post('/attempts/:attemptId/exits', estudiante, eventos, validateBody(exitEventSchema), exits.exit);
router.post('/attempts/:attemptId/beat', estudiante, eventos, validateBody(attemptBeatSchema), exits.beat);
router.put('/attempts/:attemptId/draft', estudiante, eventos, validateBody(attemptDraftSchema), exits.draft);
router.put('/attempts/:attemptId/exit-justification', estudiante, validateBody(exitJustificationSchema), exits.justify);

export default router;
