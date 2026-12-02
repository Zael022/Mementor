import { Router } from 'express';
import * as library from '../controllers/libraryController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody, validateQuery } from '../middlewares/common.js';
import { receiveBook } from '../middlewares/upload.js';
import { bookReviewSchema, bookUpdateSchema, booksQuerySchema, readingBeatSchema, readingProgressSchema } from '../validators/schemas.js';

// Parte G. Leer: cualquier persona de la institución. Subir: administración y docentes (los docentes quedan en revisión).
const router = Router();
const subir = limiter({ name: 'biblioteca-subir', windowMinutes: 60, max: 30, key: (req) => req.user?.id ?? req.ip });
const descargar = limiter({ name: 'biblioteca-descargar', windowMinutes: 10, max: 60, key: (req) => req.user?.id ?? req.ip });
const latidos = limiter({ name: 'biblioteca-latidos', windowMinutes: 1, max: 6, key: (req) => req.user?.id ?? req.ip });

router.get('/library/books', requireAuth, validateQuery(booksQuerySchema), library.list);
router.post('/library/books', requireRole('institution_admin', 'teacher'), subir, receiveBook, library.upload);
router.get('/library/books/:bookId', requireAuth, library.get);
router.patch('/library/books/:bookId', requireRole('institution_admin', 'teacher'), validateBody(bookUpdateSchema), library.update);
router.post('/library/books/:bookId/review', requireRole('institution_admin'), validateBody(bookReviewSchema), library.review);
router.delete('/library/books/:bookId', requireRole('institution_admin', 'teacher'), library.remove);
router.get('/library/books/:bookId/content', requireAuth, descargar, library.content);
router.get('/library/books/:bookId/cover', requireAuth, library.cover);
router.post('/library/books/:bookId/download-link', requireAuth, descargar, library.link);
router.get('/library/files/:token', requireAuth, descargar, library.file);
router.put('/library/books/:bookId/progress', requireAuth, validateBody(readingProgressSchema), library.progress);
router.post('/library/reading/beat', requireRole('student'), latidos, validateBody(readingBeatSchema), library.beat);
router.get('/library/reading/me', requireAuth, library.myReading);

router.get('/courses/:courseId/readings', requireAuth, library.readings);
router.put('/courses/:courseId/readings/:bookId', requireRole('institution_admin', 'teacher'), library.assign);
router.delete('/courses/:courseId/readings/:bookId', requireRole('institution_admin', 'teacher'), library.unassign);

export default router;
