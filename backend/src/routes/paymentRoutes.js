import { Router } from 'express';
import * as payments from '../controllers/paymentController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { nombreProveedor } from '../payments/providers.js';
import { notFound } from '../utils/AppError.js';
import { paymentsQuerySchema, refundDecisionSchema, refundRequestSchema, simulatedPaySchema } from '../validators/schemas.js';

// Parte J3. Pagar exige cuenta personal; el webhook lo firma el proveedor; la pasarela de pruebas solo existe en modo simulado.
const router = Router();
const pagar = limiter({ name: 'pagos-inicio', windowMinutes: 60, max: 20, key: (req) => req.user?.id ?? req.ip });
const pasarela = limiter({ name: 'pasarela-pruebas', windowMinutes: 10, max: 30, key: (req) => req.ip });
const soloSimulado = (req, res, next) => { if (nombreProveedor() !== 'simulado') throw notFound(); next(); };

router.post('/catalog/:listingId/checkout', requireRole('learner'), pagar, payments.checkout);
router.post('/payments/webhooks/:provider', limiter({ name: 'webhooks-pago', windowMinutes: 1, max: 120, key: (req) => req.ip }), payments.webhook);
router.get('/payments/mine', requireRole('learner'), payments.mine);
router.get('/payments/:paymentId', requireRole('learner'), payments.detail);
router.get('/payments/:paymentId/receipt', requireRole('learner'), payments.receipt);
router.post('/payments/:paymentId/refund-request', requireRole('learner'), validateBody(refundRequestSchema), payments.requestRefund);
router.get('/institution/sales', requireRole('institution_admin'), validateQuery(paymentsQuerySchema), payments.sales);
router.post('/refund-requests/:requestId/decide', requireRole('institution_admin'), validateBody(refundDecisionSchema), payments.decideRefund);

router.get('/test-gateway/sessions/:reference', soloSimulado, pasarela, payments.gatewaySession);
router.post('/test-gateway/sessions/:reference/pay', soloSimulado, pasarela, validateBody(simulatedPaySchema), payments.gatewayPay);

export default router;
