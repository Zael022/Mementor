import { Router } from 'express';
import * as attendance from '../controllers/attendanceController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { receiveProof } from '../middlewares/upload.js';
import { attendanceQuerySchema, justificationDaysSchema, justificationReviewSchema, rollQuerySchema, rollSchema } from '../validators/schemas.js';

// Asistencia (Parte I): el permiso por curso y por persona se valida en el servicio.
const router = Router();
const teacher = requireRole('teacher');
const proofLimiter = limiter({ name: 'comprobantes', windowMinutes: 10, max: 20, key: (req) => req.user?.id ?? req.ip });

router.get('/courses/:courseId/attendance/roll', teacher, validateQuery(rollQuerySchema), attendance.roll);
router.put('/courses/:courseId/attendance/roll', teacher, validateBody(rollSchema), attendance.saveRoll);
router.get('/courses/:courseId/attendance', requireAuth, validateQuery(attendanceQuerySchema), attendance.list);
router.get('/courses/:courseId/attendance.csv', requireRole('teacher', 'institution_admin'), validateQuery(attendanceQuerySchema), attendance.exportCsv);
router.get('/courses/:courseId/justifications', teacher, validateQuery(attendanceQuerySchema), attendance.inbox);
router.post('/attendance/:recordId/justifications', requireRole('student'), proofLimiter, receiveProof, attendance.justify);
router.post('/justifications/:justificationId/review', teacher, validateBody(justificationReviewSchema), attendance.review);
router.get('/justifications/:justificationId/proof', requireAuth, attendance.proof);
router.get('/institution/attendance-settings', requireRole('institution_admin', 'teacher', 'student'), attendance.settings);
router.patch('/institution/attendance-settings', requireRole('institution_admin'), validateBody(justificationDaysSchema), attendance.updateSettings);

export default router;
