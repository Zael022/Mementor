import { Router } from 'express';
import * as docente from '../controllers/teachingController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import {
  examGenerateSchema, lessonFromPlanSchema, lessonPlanCreateSchema, lessonPlanGenerateSchema, lessonPlanUpdateSchema, rubricSchema,
} from '../validators/schemas.js';

// Fase 5b: herramientas de IA del docente (39, 40 y 42). Todo queda en borrador para revisión humana.
const router = Router();
const staff = requireRole('institution_admin', 'teacher');
const escribir = limiter({ name: 'docencia', windowMinutes: 1, max: 60 });
// Lo que llama a la IA tiene un límite por minuto más estricto (además de la cuota diaria del servidor).
const ia = limiter({ name: 'docencia-ia', windowMinutes: 1, max: 6 });

router.post('/courses/:courseId/assessments/generate', staff, ia, validateBody(examGenerateSchema), docente.generateExam);
router.post('/assessments/:assessmentId/ai-review', staff, escribir, docente.reviewExam);

router.get('/courses/:courseId/lesson-plans', staff, docente.plans);
router.post('/courses/:courseId/lesson-plans', staff, escribir, validateBody(lessonPlanCreateSchema), docente.createPlan);
router.post('/courses/:courseId/lesson-plans/generate', staff, ia, validateBody(lessonPlanGenerateSchema), docente.generatePlan);
router.get('/lesson-plans/:planId', staff, docente.plan);
router.patch('/lesson-plans/:planId', staff, escribir, validateBody(lessonPlanUpdateSchema), docente.updatePlan);
router.delete('/lesson-plans/:planId', staff, escribir, docente.deletePlan);
router.post('/lesson-plans/:planId/lesson', staff, escribir, validateBody(lessonFromPlanSchema), docente.lessonFromPlan);

router.get('/courses/:courseId/rubrics', staff, docente.courseRubrics);
// La rúbrica la consulta también quien cursa (solo aprobada y de una tarea publicada).
router.get('/assignments/:assignmentId/rubric', requireAuth, docente.rubric);
router.post('/assignments/:assignmentId/rubric/propose', staff, ia, docente.proposeRubric);
router.put('/assignments/:assignmentId/rubric', staff, escribir, validateBody(rubricSchema), docente.saveRubric);
router.post('/assignments/:assignmentId/rubric/approve', staff, escribir, docente.approveRubric);
router.delete('/assignments/:assignmentId/rubric', staff, escribir, docente.deleteRubric);

export default router;
