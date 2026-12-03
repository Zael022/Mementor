import { Router } from 'express';
import * as community from '../controllers/communityController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import {
  alertActionSchema, alertOpenSchema, alertsQuerySchema, feedbackSchema, feedbackTargetQuerySchema, feedbackUpdateSchema, forumModeratorSchema,
  forumPostSchema, forumTopicSchema, forumTopicsQuerySchema, reportSchema, safetyProtocolSchema,
} from '../validators/schemas.js';

// Parte C. La separación de salas y la privacidad se validan en los servicios; aquí, roles y límites.
// platform_admin no tiene ninguna ruta: no ve foros, retroalimentación ni alertas.
const router = Router();
const publicar = limiter({ name: 'foro-publicar', windowMinutes: 1, max: Number(process.env.FORUM_POSTS_PER_MINUTE ?? 5), key: (req) => req.user?.id ?? req.ip });
const reportar = limiter({ name: 'reportes', windowMinutes: 10, max: 10, key: (req) => req.user?.id ?? req.ip });
const opinar = limiter({ name: 'retroalimentacion', windowMinutes: 1, max: 6, key: (req) => req.user?.id ?? req.ip });
const estudiantesYDocentes = requireRole('student', 'teacher', 'learner'); // Parte J2b: el aprendiz, solo en sus salas

router.get('/courses/:courseId/feedback/mine', requireRole('student'), validateQuery(feedbackTargetQuerySchema), community.myFeedback);
router.post('/courses/:courseId/feedback', requireRole('student'), opinar, validateBody(feedbackSchema), community.createFeedback);
router.put('/feedback/:feedbackId', requireRole('student'), opinar, validateBody(feedbackUpdateSchema), community.updateFeedback);
router.delete('/feedback/:feedbackId', requireRole('student'), community.deleteFeedback);
router.get('/courses/:courseId/feedback', requireRole('teacher'), community.feedbackSummary);
router.get('/courses/:courseId/feedback/detail', requireRole('teacher'), validateQuery(feedbackTargetQuerySchema), community.feedbackDetail);
router.post('/feedback/:feedbackId/report', requireRole('teacher'), reportar, validateBody(reportSchema), community.reportFeedback);

router.get('/forums/rooms', estudiantesYDocentes, community.rooms);
router.get('/forums/status', estudiantesYDocentes, community.status);
router.post('/forums/rules/accept', estudiantesYDocentes, community.acceptRules);
router.post('/forums/notices/seen', estudiantesYDocentes, community.noticesSeen);
router.get('/forums/rooms/:slug/topics', estudiantesYDocentes, validateQuery(forumTopicsQuerySchema), community.topics);
router.post('/forums/rooms/:slug/topics', estudiantesYDocentes, publicar, validateBody(forumTopicSchema), community.createTopic);
router.get('/forums/topics/:topicId', estudiantesYDocentes, community.topic);
router.post('/forums/topics/:topicId/posts', estudiantesYDocentes, publicar, validateBody(forumPostSchema), community.reply);
router.put('/forums/posts/:postId', estudiantesYDocentes, publicar, validateBody(forumPostSchema), community.editPost);
router.delete('/forums/posts/:postId', estudiantesYDocentes, community.deletePost);
router.post('/forums/posts/:postId/reaction', estudiantesYDocentes, community.react);
router.post('/forums/posts/:postId/report', estudiantesYDocentes, reportar, validateBody(reportSchema), community.reportPost);
router.post('/forums/posts/:postId/hide', estudiantesYDocentes, validateBody(reportSchema), community.hidePost);

router.get('/institution/forum-moderators', requireRole('institution_admin'), community.moderators);
router.post('/institution/forum-moderators', requireRole('institution_admin'), validateBody(forumModeratorSchema), community.designateModerator);
router.delete('/institution/forum-moderators/:moderatorId', requireRole('institution_admin'), community.removeModerator);
router.get('/institution/safety-alerts', requireRole('institution_admin', 'auditor'), validateQuery(alertsQuerySchema), community.alerts);
router.post('/institution/safety-alerts/:alertId/open', requireRole('institution_admin'), validateBody(alertOpenSchema), community.openAlert);
router.post('/institution/safety-alerts/:alertId/actions', requireRole('institution_admin'), validateBody(alertActionSchema), community.actOnAlert);
router.put('/institution/safety-protocol', requireRole('institution_admin'), validateBody(safetyProtocolSchema), community.updateProtocol);

export default router;
