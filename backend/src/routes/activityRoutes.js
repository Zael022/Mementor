import { Router } from 'express';
import * as activity from '../controllers/activityController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { heartbeatSchema } from '../validators/schemas.js';

// Indicadores de dedicación (Parte B). platform_admin no tiene acceso a datos académicos.
const router = Router();
const latidos = limiter({ name: 'latidos', windowMinutes: 1, max: 6, key: (req) => req.user?.id ?? req.ip });

router.post('/activity/heartbeat', requireRole('student'), latidos, validateBody(heartbeatSchema), activity.heartbeat);
router.get('/courses/:courseId/activity/me', requireRole('student'), activity.mine);
router.get('/courses/:courseId/activity', requireRole('teacher'), activity.overview);
router.get('/courses/:courseId/activity.csv', requireRole('teacher'), activity.csv);
router.get('/courses/:courseId/activity/students/:studentId', requireRole('teacher'), activity.student);
router.get('/institution/activity', requireRole('institution_admin', 'auditor'), activity.aggregates);

export default router;
