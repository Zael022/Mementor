import { Router } from 'express';
import * as diagnostic from '../controllers/diagnosticController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { adaptationGenerateSchema, adaptationReviewSchema, diagnosticConfigSchema, diagnosticImportSchema, diagnosticQuestionSchema, diagnosticSubmitSchema } from '../validators/schemas.js';

// Parte J5a. El docente configura y ve resultados; quien cursa (estudiante o aprendiz) responde, salta o borra el suyo.
const router = Router();
const staff = requireRole('teacher', 'institution_admin');
const alumno = requireRole('student', 'learner');

router.get('/courses/:courseId/diagnostic/config', staff, diagnostic.getConfig);
router.put('/courses/:courseId/diagnostic/config', staff, validateBody(diagnosticConfigSchema), diagnostic.setConfig);
router.post('/courses/:courseId/diagnostic/questions', staff, validateBody(diagnosticQuestionSchema), diagnostic.addQuestion);
router.post('/courses/:courseId/diagnostic/questions/import', staff, validateBody(diagnosticImportSchema), diagnostic.importQuestion);
router.delete('/diagnostic-questions/:questionId', staff, diagnostic.deleteQuestion);
router.get('/courses/:courseId/diagnostic/results', staff, diagnostic.results);

router.get('/courses/:courseId/diagnostic', alumno, diagnostic.mine);
router.post('/courses/:courseId/diagnostic', alumno, validateBody(diagnosticSubmitSchema), diagnostic.submit);
router.post('/courses/:courseId/diagnostic/skip', alumno, diagnostic.skip);
router.delete('/courses/:courseId/diagnostic', alumno, diagnostic.deleteMine);

// Parte J5b: versiones adaptadas. El docente genera y revisa; quien cursa ve las aprobadas.
const generar = limiter({ name: 'adaptaciones', windowMinutes: 10, max: 20, key: (req) => req.user?.id ?? req.ip });
router.get('/lessons/:lessonId/adaptations', requireAuth, diagnostic.listAdaptations);
router.post('/lessons/:lessonId/adaptations', staff, generar, validateBody(adaptationGenerateSchema), diagnostic.generateAdaptation);
router.patch('/adaptations/:adaptationId', staff, validateBody(adaptationReviewSchema), diagnostic.reviewAdaptation);
router.delete('/adaptations/:adaptationId', staff, diagnostic.deleteAdaptation);
router.post('/adaptations/:adaptationId/view', alumno, diagnostic.viewAdaptation);

export default router;
