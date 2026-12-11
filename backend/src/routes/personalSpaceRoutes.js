import { Router } from 'express';
import * as espacio from '../controllers/personalSpaceController.js';
import { requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { focusFinishSchema, focusStartSchema, goalSchema, goalUpdateSchema, noteSchema, noteUpdateSchema } from '../validators/schemas.js';

// Fase 4b: Pomodoro, metas y apuntes de estudiantes y aprendices.
const router = Router();
const persona = requireRole('student', 'learner');
const escribir = limiter({ name: 'espacio-personal', windowMinutes: 1, max: 60 });

router.get('/me/focus', persona, espacio.focusSummary);
router.post('/me/focus/sessions', persona, escribir, validateBody(focusStartSchema), espacio.startFocus);
router.post('/me/focus/sessions/:id/finish', persona, escribir, validateBody(focusFinishSchema), espacio.finishFocus);

router.get('/me/goals', persona, espacio.listGoals);
router.post('/me/goals', persona, escribir, validateBody(goalSchema), espacio.createGoal);
router.patch('/me/goals/:id', persona, escribir, validateBody(goalUpdateSchema), espacio.updateGoal);
router.delete('/me/goals/:id', persona, escribir, espacio.deleteGoal);

router.get('/me/notes', persona, espacio.listNotes);
router.post('/me/notes', persona, escribir, validateBody(noteSchema), espacio.createNote);
router.patch('/me/notes/:id', persona, escribir, validateBody(noteUpdateSchema), espacio.updateNote);
router.delete('/me/notes/:id', persona, escribir, espacio.deleteNote);

router.get('/me/space/courses', persona, espacio.myCourses);
export default router;
