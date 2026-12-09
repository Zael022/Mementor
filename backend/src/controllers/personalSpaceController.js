import * as espacio from '../services/personalSpaceService.js';
import { readId } from '../utils/http.js';

// Fase 4b: espacio personal. Siempre actúa sobre la persona de la sesión.
const idDe = (req) => readId(req.params.id);

export const focusSummary = async (req, res) => res.json({ data: await espacio.resumenEnfoque(req.user) });
export const startFocus = async (req, res) => res.status(201).json({ data: await espacio.iniciarEnfoque(req.user, req.body) });
export const finishFocus = async (req, res) => res.json({ data: await espacio.terminarEnfoque(req.user, idDe(req), req.body) });

export const listGoals = async (req, res) => res.json({ data: await espacio.listarMetas(req.user, { incluirArchivadas: req.query.archived === '1' }) });
export const createGoal = async (req, res) => res.status(201).json({ data: await espacio.crearMeta(req.user, req.body) });
export const updateGoal = async (req, res) => res.json({ data: await espacio.actualizarMeta(req.user, idDe(req), req.body) });
export const deleteGoal = async (req, res) => { await espacio.borrarMeta(req.user, idDe(req)); res.status(204).end(); };

export const listNotes = async (req, res) => res.json({ data: await espacio.listarApuntes(req.user, { q: req.query.q, courseId: req.query.courseId ? readId(req.query.courseId) : null }) });
export const createNote = async (req, res) => res.status(201).json({ data: await espacio.crearApunte(req.user, req.body) });
export const updateNote = async (req, res) => res.json({ data: await espacio.actualizarApunte(req.user, idDe(req), req.body) });
export const deleteNote = async (req, res) => { await espacio.borrarApunte(req.user, idDe(req)); res.status(204).end(); };

export const myCourses = async (req, res) => res.json({ data: await espacio.misCursos(req.user) });
