import { Router } from 'express';
import * as catalog from '../controllers/catalogController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { audienceSchema, catalogQuerySchema, listingModerationSchema, listingReviewSchema, listingSchema, listingStatusQuerySchema } from '../validators/schemas.js';

// Parte J2. El catálogo se lee sin sesión; matricularse exige una cuenta personal.
const router = Router();
const lectura = limiter({ name: 'catalogo-lectura', windowMinutes: 1, max: 120, key: (req) => req.ip });
const matricula = limiter({ name: 'catalogo-matricula', windowMinutes: 60, max: 20, key: (req) => req.user?.id ?? req.ip });
const staff = requireRole('institution_admin', 'teacher');

router.get('/catalog', lectura, validateQuery(catalogQuerySchema), catalog.list);
router.get('/catalog/:listingId', lectura, catalog.detail);
router.post('/catalog/:listingId/enroll', requireRole('learner'), matricula, catalog.enroll);
router.delete('/catalog/enrollments/:courseId', requireRole('learner'), catalog.leave);

router.put('/courses/:courseId/audience', requireRole('institution_admin'), validateBody(audienceSchema), catalog.setAudience);
router.get('/courses/:courseId/listing', staff, catalog.getListing);
router.put('/courses/:courseId/listing', staff, validateBody(listingSchema), catalog.saveListing);
router.post('/courses/:courseId/listing/submit', staff, catalog.submitListing);
router.post('/courses/:courseId/listing/review', requireRole('institution_admin'), validateBody(listingReviewSchema), catalog.reviewListing);
router.get('/institution/catalog-listings', requireRole('institution_admin'), validateQuery(listingStatusQuerySchema), catalog.institutionListings);

router.get('/platform/catalog-listings', requireRole('platform_admin'), validateQuery(listingStatusQuerySchema), catalog.platformListings);
router.post('/platform/catalog-listings/:listingId/moderate', requireRole('platform_admin'), validateBody(listingModerationSchema), catalog.moderate);

export default router;
