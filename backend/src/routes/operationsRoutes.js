import { Router } from 'express';
import * as ops from '../controllers/operationsController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import {
  findingSchema, findingUpdateSchema, flagSchema, groupMembersSchema, groupSchema, importUsersSchema, periodSchema,
  ticketReplySchema, ticketSchema, ticketUpdateSchema,
} from '../validators/schemas.js';

// Fase 4a: rutas de operación y paneles. El alcance por institución se aplica en los servicios.
const router = Router();
const plataforma = requireRole('platform_admin');
const direccion = requireRole('institution_admin');
const escribir = limiter({ name: 'operacion-escritura', windowMinutes: 1, max: 30 });
const importar = limiter({ name: 'importacion-personas', windowMinutes: 10, max: 10 });

router.get('/platform/flags', plataforma, ops.listFlags);
router.put('/platform/flags/:key', plataforma, escribir, validateBody(flagSchema), ops.saveFlag);
router.delete('/platform/flags/:key/institutions/:institutionId', plataforma, escribir, ops.removeFlagOverride);
router.get('/me/flags', requireAuth, ops.myFlags);
router.get('/platform/health', plataforma, ops.systemHealth);
router.get('/platform/accounts', plataforma, ops.globalAccounts);

router.get('/support/tickets', requireAuth, ops.listTickets);
router.post('/support/tickets', requireAuth, limiter({ name: 'soporte-nuevo', windowMinutes: 60, max: 10 }), validateBody(ticketSchema), ops.openTicket);
router.get('/support/tickets/:ticketId', requireAuth, ops.getTicket);
router.post('/support/tickets/:ticketId/messages', requireAuth, escribir, validateBody(ticketReplySchema), ops.replyTicket);
router.patch('/support/tickets/:ticketId', requireRole('institution_admin', 'platform_admin'), escribir, validateBody(ticketUpdateSchema), ops.updateTicket);
router.get('/support/tickets/:ticketId/assignees', requireRole('institution_admin', 'platform_admin'), ops.ticketAssignees);

router.get('/audit/findings', requireRole('institution_admin', 'auditor'), ops.listFindings);
router.post('/audit/findings', requireRole('auditor'), escribir, validateBody(findingSchema), ops.createFinding);
router.patch('/audit/findings/:findingId', requireRole('institution_admin', 'auditor'), escribir, validateBody(findingUpdateSchema), ops.updateFinding);

router.get('/institution/periods', requireRole('institution_admin', 'auditor'), ops.listPeriods);
router.post('/institution/periods', direccion, escribir, validateBody(periodSchema), ops.createPeriod);
router.delete('/institution/periods/:periodId', direccion, escribir, ops.deletePeriod);
router.get('/institution/groups', requireRole('institution_admin', 'auditor'), ops.listGroups);
router.post('/institution/groups', direccion, escribir, validateBody(groupSchema), ops.createGroup);
router.delete('/institution/groups/:groupId', direccion, escribir, ops.deleteGroup);
router.get('/institution/groups/:groupId/members', direccion, ops.groupMembers);
router.post('/institution/groups/:groupId/members', direccion, escribir, validateBody(groupMembersSchema), ops.addGroupMembers);
router.delete('/institution/groups/:groupId/members/:userId', direccion, escribir, ops.removeGroupMember);
router.post('/institution/users/import', direccion, importar, validateBody(importUsersSchema), ops.importUsers);
router.get('/institution/policies', requireRole('institution_admin', 'auditor'), ops.policies);

router.get('/institution/academic-analytics', requireRole('institution_admin', 'auditor'), ops.academicAnalytics);
router.get('/reports', requireRole('institution_admin', 'auditor', 'platform_admin'), ops.listReports);
router.get('/reports/:key.csv', requireRole('institution_admin', 'auditor', 'platform_admin'), ops.downloadReport);
export default router;
