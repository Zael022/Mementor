import { Router } from 'express';
import * as searchController from '../controllers/searchController.js';
import { requireAuth } from '../middlewares/auth.js';
import { limiter, validateQuery } from '../middlewares/common.js';
import { globalSearchSchema } from '../validators/schemas.js';

// Búsqueda global: requiere sesión y se limita por persona; los permisos se resuelven en el servicio.
const router = Router();
const searchLimiter = limiter({ name: 'global-search', windowMinutes: 1, max: 90, key: (req) => req.user?.id ?? req.ip });
router.get('/search', requireAuth, searchLimiter, validateQuery(globalSearchSchema), searchController.search);

export default router;
