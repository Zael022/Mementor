import { Router } from 'express';
import * as personalization from '../controllers/personalizationController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { preferencesSchema, selfReviewSchema, studyPlanItemSchema, studyPlanSchema, unsubscribeSchema } from '../validators/schemas.js';

// Preferencias de la cuenta, repaso espaciado y plan de estudio.
const router = Router();
const student = requireRole('student');

router.get('/me/preferences', requireAuth, personalization.getPreferences);
router.get('/me/notifications', requireAuth, personalization.myNotifications);
router.patch('/me/preferences', requireAuth, validateBody(preferencesSchema), personalization.updatePreferences);
// Baja de avisos por correo con el enlace del propio correo: no pide sesión, el enlace es de un solo uso (Parte F).
router.post('/notifications/unsubscribe', limiter({ name: 'avisos-baja', windowMinutes: 15, max: 30 }), validateBody(unsubscribeSchema), personalization.unsubscribe);

router.get('/me/reviews', student, personalization.myReviews);
router.post('/topics/:topicId/reviews', student, validateBody(selfReviewSchema), personalization.selfReview);

router.get('/courses/:courseId/study-plan', student, personalization.activePlan);
router.post('/courses/:courseId/study-plan', student, validateBody(studyPlanSchema), personalization.createPlan);
router.patch('/study-plan-items/:itemId', student, validateBody(studyPlanItemSchema), personalization.updatePlanItem);
router.delete('/study-plans/:planId', student, personalization.archivePlan);
export default router;
