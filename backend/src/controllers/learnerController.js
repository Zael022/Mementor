import * as bienvenida from '../services/onboardingService.js';
import * as camino from '../services/learnerPathService.js';
import * as tarjetas from '../services/flashcardService.js';
import * as conocimiento from '../services/personalKnowledgeService.js';
import * as proyectos from '../services/learnerProjectService.js';
import { readId } from '../utils/http.js';

// Fase 5a: aprendiz e IA personal. Siempre actúa sobre la persona de la sesión.
const idDe = (req) => readId(req.params.id);
const hijoDe = (req, nombre) => readId(req.params[nombre]);
const ok = (res, data, status = 200) => res.status(status).json({ data });

export const onboarding = async (req, res) => ok(res, await bienvenida.estado(req.user));
export const saveOnboarding = async (req, res) => ok(res, await bienvenida.actualizar(req.user, req.body));
export const restartOnboarding = async (req, res) => ok(res, await bienvenida.reiniciar(req.user));

export const profile = async (req, res) => ok(res, await camino.perfil(req.user));
export const saveProfile = async (req, res) => ok(res, await camino.guardarPerfil(req.user, req.body));

export const diagnostics = async (req, res) => ok(res, await camino.listarDiagnosticos(req.user));
export const startDiagnostic = async (req, res) => {
  const resultado = await camino.iniciarDiagnostico(req.user, req.body);
  ok(res, resultado, resultado.diagnostic ? 201 : 200);
};
export const diagnostic = async (req, res) => ok(res, await camino.verDiagnostico(req.user, idDe(req)));
export const answerDiagnostic = async (req, res) => ok(res, await camino.responder(req.user, idDe(req), hijoDe(req, 'itemId'), req.body));
export const selfAssess = async (req, res) => ok(res, await camino.autoevaluar(req.user, idDe(req), hijoDe(req, 'itemId'), req.body.outcome));
export const diagnosticStatus = async (req, res) => ok(res, await camino.cambiarEstadoDiagnostico(req.user, idDe(req), req.body.status));

export const skills = async (req, res) => ok(res, await camino.habilidades(req.user));
export const declareSkills = async (req, res) => ok(res, await camino.declararHabilidades(req.user, req.body));
export const deleteSkill = async (req, res) => { await camino.borrarHabilidad(req.user, idDe(req)); res.status(204).end(); };

export const routes = async (req, res) => ok(res, await camino.listarRutas(req.user));
export const route = async (req, res) => ok(res, await camino.verRuta(req.user, idDe(req)));
export const generateRoute = async (req, res) => {
  const resultado = await camino.generarRuta(req.user, req.body);
  ok(res, resultado, resultado.route ? 201 : 200);
};
export const createRoute = async (req, res) => ok(res, await camino.crearRuta(req.user, req.body), 201);
export const updateRoute = async (req, res) => ok(res, await camino.actualizarRuta(req.user, idDe(req), req.body));
export const deleteRoute = async (req, res) => { await camino.borrarRuta(req.user, idDe(req)); res.status(204).end(); };
export const adaptRoute = async (req, res) => ok(res, await camino.adaptarRuta(req.user, idDe(req)));
export const addStep = async (req, res) => ok(res, await camino.agregarPaso(req.user, idDe(req), req.body), 201);
export const updateStep = async (req, res) => ok(res, await camino.actualizarPaso(req.user, idDe(req), hijoDe(req, 'stepId'), req.body));
export const deleteStep = async (req, res) => ok(res, await camino.borrarPaso(req.user, idDe(req), hijoDe(req, 'stepId')));
export const orderSteps = async (req, res) => ok(res, await camino.ordenarPasos(req.user, idDe(req), req.body.order));

export const decks = async (req, res) => ok(res, await tarjetas.listarMazos(req.user));
export const createDeck = async (req, res) => ok(res, await tarjetas.crearMazo(req.user, req.body), 201);
export const deck = async (req, res) => ok(res, await tarjetas.verMazo(req.user, idDe(req)));
export const updateDeck = async (req, res) => ok(res, await tarjetas.actualizarMazo(req.user, idDe(req), req.body));
export const deleteDeck = async (req, res) => { await tarjetas.borrarMazo(req.user, idDe(req)); res.status(204).end(); };
export const addCards = async (req, res) => ok(res, await tarjetas.agregarTarjetas(req.user, idDe(req), req.body.cards), 201);
export const updateCard = async (req, res) => ok(res, await tarjetas.actualizarTarjeta(req.user, idDe(req), req.body));
export const deleteCard = async (req, res) => { await tarjetas.borrarTarjeta(req.user, idDe(req)); res.status(204).end(); };
export const dueCards = async (req, res) => ok(res, await tarjetas.pendientes(req.user, { deckId: req.query.deckId ? readId(req.query.deckId) : null }));
export const reviewCard = async (req, res) => ok(res, await tarjetas.repasar(req.user, idDe(req), req.body.grade));
export const generateCards = async (req, res) => ok(res, await tarjetas.generar(req.user, req.body));

export const knowledge = async (req, res) => ok(res, await conocimiento.estado(req.user));
export const addKnowledgeText = async (req, res) => ok(res, await conocimiento.agregarTexto(req.user, req.body), 201);
export const addKnowledgeFile = async (req, res) => ok(res, await conocimiento.agregarArchivo(req.user, req.file, req.body?.title), 201);
export const knowledgeDocument = async (req, res) => ok(res, await conocimiento.verDocumento(req.user, idDe(req)));
export const deleteKnowledgeDocument = async (req, res) => { await conocimiento.borrarDocumento(req.user, idDe(req)); res.status(204).end(); };
export const askKnowledge = async (req, res) => ok(res, await conocimiento.preguntar(req.user, req.body.question));

// Fase 5b (48): proyectos prácticos del aprendiz.
export const projects = async (req, res) => ok(res, await proyectos.listar(req.user));
export const project = async (req, res) => ok(res, await proyectos.ver(req.user, idDe(req)));
export const generateProject = async (req, res) => {
  const resultado = await proyectos.generar(req.user, req.body);
  ok(res, resultado, resultado.project ? 201 : 200);
};
export const createProject = async (req, res) => ok(res, await proyectos.crear(req.user, req.body), 201);
export const updateProject = async (req, res) => ok(res, await proyectos.actualizar(req.user, idDe(req), req.body));
export const markMilestone = async (req, res) => ok(res, await proyectos.marcarHito(req.user, idDe(req), Number(req.params.index), req.body.done));
export const deleteProject = async (req, res) => { await proyectos.borrar(req.user, idDe(req)); res.status(204).end(); };
export const projectToRoute = async (req, res) => ok(res, await proyectos.agregarARuta(req.user, idDe(req), req.body.routeId));
