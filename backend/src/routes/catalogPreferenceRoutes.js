import { Router } from 'express';
import * as controller from '../controllers/catalogPreferenceController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { catalogPreferenceSchema, catalogRecommendationQuerySchema } from '../validators/schemas.js';

const router = Router();
const learner = requireRole('learner');
const recommendationLimit = limiter({ name: 'catalog-recommendations', windowMinutes: 1, max: 30, key: (req) => String(req.user.id) });
router.get('/me/catalog-preferences', learner, controller.get);
router.put('/me/catalog-preferences', learner, validateBody(catalogPreferenceSchema), controller.save);
router.delete('/me/catalog-preferences', learner, controller.skip);
router.get('/me/catalog-recommendations', learner, recommendationLimit, validateQuery(catalogRecommendationQuerySchema), controller.recommendations);
export default router;
