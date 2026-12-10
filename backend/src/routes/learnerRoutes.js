import { Router } from 'express';
import * as aprendiz from '../controllers/learnerController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { receivePersonalDocument } from '../middlewares/upload.js';
import {
  cardReviewSchema, cardUpdateSchema, cardsGenerateSchema, cardsSchema, deckSchema, deckUpdateSchema, diagnosticAnswerSchema,
  diagnosticSelfSchema, diagnosticStartSchema, diagnosticStatusSchema, knowledgeAskSchema, knowledgeTextSchema, learnerProfileSchema,
  onboardingSchema, routeCreateSchema, routeGenerateSchema, routeOrderSchema, routeStepSchema, routeStepUpdateSchema, routeUpdateSchema,
  skillsManualSchema, projectCreateSchema, projectGenerateSchema, projectMilestoneSchema, projectRouteSchema, projectUpdateSchema,
} from '../validators/schemas.js';

// Fase 5a: recorrido, perfil, diagnóstico y rutas (aprendiz); tarjetas y base personal (estudiante y aprendiz).
const router = Router();
const aprendizRol = requireRole('learner');
const persona = requireRole('student', 'learner');
const escribir = limiter({ name: 'aprendiz', windowMinutes: 1, max: 60 });
// Lo que llama a la IA tiene un límite por minuto más estricto (además de la cuota diaria del servidor).
const ia = limiter({ name: 'aprendiz-ia', windowMinutes: 1, max: 6 });

// El estado del recorrido lo consultan todos los roles: fuera del aprendiz responde «no aplica».
router.get('/me/onboarding', requireAuth, aprendiz.onboarding);
router.put('/me/onboarding', aprendizRol, escribir, validateBody(onboardingSchema), aprendiz.saveOnboarding);
router.post('/me/onboarding/restart', aprendizRol, escribir, aprendiz.restartOnboarding);

router.get('/me/learning/profile', aprendizRol, aprendiz.profile);
router.put('/me/learning/profile', aprendizRol, escribir, validateBody(learnerProfileSchema), aprendiz.saveProfile);

router.get('/me/learning/diagnostics', aprendizRol, aprendiz.diagnostics);
router.post('/me/learning/diagnostics', aprendizRol, ia, validateBody(diagnosticStartSchema), aprendiz.startDiagnostic);
router.get('/me/learning/diagnostics/:id', aprendizRol, aprendiz.diagnostic);
router.post('/me/learning/diagnostics/:id/items/:itemId/answer', aprendizRol, escribir, validateBody(diagnosticAnswerSchema), aprendiz.answerDiagnostic);
router.post('/me/learning/diagnostics/:id/items/:itemId/self', aprendizRol, escribir, validateBody(diagnosticSelfSchema), aprendiz.selfAssess);
router.patch('/me/learning/diagnostics/:id', aprendizRol, escribir, validateBody(diagnosticStatusSchema), aprendiz.diagnosticStatus);

router.get('/me/learning/skills', aprendizRol, aprendiz.skills);
router.put('/me/learning/skills', aprendizRol, escribir, validateBody(skillsManualSchema), aprendiz.declareSkills);
router.delete('/me/learning/skills/:id', aprendizRol, escribir, aprendiz.deleteSkill);

router.get('/me/learning/routes', aprendizRol, aprendiz.routes);
router.post('/me/learning/routes', aprendizRol, escribir, validateBody(routeCreateSchema), aprendiz.createRoute);
router.post('/me/learning/routes/generate', aprendizRol, ia, validateBody(routeGenerateSchema), aprendiz.generateRoute);
router.get('/me/learning/routes/:id', aprendizRol, aprendiz.route);
router.patch('/me/learning/routes/:id', aprendizRol, escribir, validateBody(routeUpdateSchema), aprendiz.updateRoute);
router.delete('/me/learning/routes/:id', aprendizRol, escribir, aprendiz.deleteRoute);
router.post('/me/learning/routes/:id/adapt', aprendizRol, ia, aprendiz.adaptRoute);
router.post('/me/learning/routes/:id/steps', aprendizRol, escribir, validateBody(routeStepSchema), aprendiz.addStep);
router.put('/me/learning/routes/:id/order', aprendizRol, escribir, validateBody(routeOrderSchema), aprendiz.orderSteps);
router.patch('/me/learning/routes/:id/steps/:stepId', aprendizRol, escribir, validateBody(routeStepUpdateSchema), aprendiz.updateStep);
router.delete('/me/learning/routes/:id/steps/:stepId', aprendizRol, escribir, aprendiz.deleteStep);

router.get('/me/flashcards/decks', persona, aprendiz.decks);
router.post('/me/flashcards/decks', persona, escribir, validateBody(deckSchema), aprendiz.createDeck);
router.get('/me/flashcards/decks/:id', persona, aprendiz.deck);
router.patch('/me/flashcards/decks/:id', persona, escribir, validateBody(deckUpdateSchema), aprendiz.updateDeck);
router.delete('/me/flashcards/decks/:id', persona, escribir, aprendiz.deleteDeck);
router.post('/me/flashcards/decks/:id/cards', persona, escribir, validateBody(cardsSchema), aprendiz.addCards);
router.get('/me/flashcards/due', persona, aprendiz.dueCards);
router.post('/me/flashcards/generate', persona, ia, validateBody(cardsGenerateSchema), aprendiz.generateCards);
router.patch('/me/flashcards/:id', persona, escribir, validateBody(cardUpdateSchema), aprendiz.updateCard);
router.delete('/me/flashcards/:id', persona, escribir, aprendiz.deleteCard);
router.post('/me/flashcards/:id/review', persona, escribir, validateBody(cardReviewSchema), aprendiz.reviewCard);

router.get('/me/knowledge', persona, aprendiz.knowledge);
router.post('/me/knowledge/documents', persona, escribir, validateBody(knowledgeTextSchema), aprendiz.addKnowledgeText);
router.post('/me/knowledge/files', persona, escribir, receivePersonalDocument, aprendiz.addKnowledgeFile);
router.get('/me/knowledge/documents/:id', persona, aprendiz.knowledgeDocument);
router.delete('/me/knowledge/documents/:id', persona, escribir, aprendiz.deleteKnowledgeDocument);
router.post('/me/knowledge/ask', persona, ia, validateBody(knowledgeAskSchema), aprendiz.askKnowledge);
// Fase 5b (48): proyectos prácticos del aprendiz.
router.get('/me/projects', aprendizRol, aprendiz.projects);
router.post('/me/projects', aprendizRol, escribir, validateBody(projectCreateSchema), aprendiz.createProject);
router.post('/me/projects/generate', aprendizRol, ia, validateBody(projectGenerateSchema), aprendiz.generateProject);
router.get('/me/projects/:id', aprendizRol, aprendiz.project);
router.patch('/me/projects/:id', aprendizRol, escribir, validateBody(projectUpdateSchema), aprendiz.updateProject);
router.put('/me/projects/:id/milestones/:index', aprendizRol, escribir, validateBody(projectMilestoneSchema), aprendiz.markMilestone);
router.post('/me/projects/:id/route', aprendizRol, escribir, validateBody(projectRouteSchema), aprendiz.projectToRoute);
router.delete('/me/projects/:id', aprendizRol, escribir, aprendiz.deleteProject);

export default router;
