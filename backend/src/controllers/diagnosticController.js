import * as adaptations from '../services/adaptationService.js';
import * as diagnostic from '../services/diagnosticService.js';

// Parte J5a: diagnóstico inicial del curso.
export const getConfig = async (req, res) => res.json({ data: await diagnostic.getConfig(req.user, req.params.courseId) });
export const setConfig = async (req, res) => res.json({ data: await diagnostic.setConfig(req.user, req.params.courseId, req.body) });
export const addQuestion = async (req, res) => res.status(201).json({ data: await diagnostic.addQuestion(req.user, req.params.courseId, req.body) });
export const importQuestion = async (req, res) => res.status(201).json({ data: await diagnostic.importQuestion(req.user, req.params.courseId, req.body) });
export const deleteQuestion = async (req, res) => { await diagnostic.deleteQuestion(req.user, req.params.questionId); res.status(204).end(); };
export const results = async (req, res) => res.json({ data: await diagnostic.results(req.user, req.params.courseId) });
export const mine = async (req, res) => res.json({ data: await diagnostic.getForStudent(req.user, req.params.courseId) });
export const submit = async (req, res) => res.json({ data: await diagnostic.submit(req.user, req.params.courseId, req.body) });
export const skip = async (req, res) => res.json({ data: await diagnostic.skip(req.user, req.params.courseId) });
export const deleteMine = async (req, res) => { await diagnostic.deleteMine(req.user, req.params.courseId); res.status(204).end(); };

// Parte J5b: versiones adaptadas de una lección.
export const listAdaptations = async (req, res) => res.json({ data: await adaptations.list(req.user, req.params.lessonId) });
export const generateAdaptation = async (req, res) => res.status(201).json({ data: await adaptations.generate(req.user, req.params.lessonId, req.body.kind) });
export const reviewAdaptation = async (req, res) => res.json({ data: await adaptations.review(req.user, req.params.adaptationId, req.body.status) });
export const deleteAdaptation = async (req, res) => { await adaptations.remove(req.user, req.params.adaptationId); res.status(204).end(); };
export const viewAdaptation = async (req, res) => { await adaptations.view(req.user, req.params.adaptationId); res.status(204).end(); };

