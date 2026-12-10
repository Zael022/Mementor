import * as docencia from '../services/teachingService.js';
import { readId } from '../utils/http.js';

// Fase 5b: examen borrador, planes de clase y rúbricas. El acceso al curso se comprueba en el servicio.
const ok = (res, data, status = 200) => res.status(status).json({ data });
const conRecurso = (resultado, clave) => (resultado[clave] ? 201 : 200);

export const generateExam = async (req, res) => {
  const resultado = await docencia.generarExamen(req.user, readId(req.params.courseId), req.body);
  ok(res, resultado, conRecurso(resultado, 'assessment'));
};
export const reviewExam = async (req, res) => ok(res, await docencia.marcarExamenRevisado(req.user, readId(req.params.assessmentId)));

export const plans = async (req, res) => ok(res, await docencia.listarPlanes(req.user, readId(req.params.courseId)));
export const generatePlan = async (req, res) => {
  const resultado = await docencia.generarPlan(req.user, readId(req.params.courseId), req.body);
  ok(res, resultado, conRecurso(resultado, 'plan'));
};
export const createPlan = async (req, res) => ok(res, await docencia.crearPlan(req.user, readId(req.params.courseId), req.body), 201);
export const plan = async (req, res) => ok(res, await docencia.verPlan(req.user, readId(req.params.planId)));
export const updatePlan = async (req, res) => ok(res, await docencia.actualizarPlan(req.user, readId(req.params.planId), req.body));
export const deletePlan = async (req, res) => { await docencia.borrarPlan(req.user, readId(req.params.planId)); res.status(204).end(); };
export const lessonFromPlan = async (req, res) => ok(res, await docencia.crearLeccionDesdePlan(req.user, readId(req.params.planId), req.body), 201);

export const courseRubrics = async (req, res) => ok(res, await docencia.tareasConRubrica(req.user, readId(req.params.courseId)));
export const rubric = async (req, res) => ok(res, await docencia.verRubrica(req.user, readId(req.params.assignmentId)));
export const proposeRubric = async (req, res) => ok(res, await docencia.proponerRubrica(req.user, readId(req.params.assignmentId)));
export const saveRubric = async (req, res) => ok(res, await docencia.guardarRubrica(req.user, readId(req.params.assignmentId), req.body));
export const approveRubric = async (req, res) => ok(res, await docencia.aprobarRubrica(req.user, readId(req.params.assignmentId)));
export const deleteRubric = async (req, res) => { await docencia.borrarRubrica(req.user, readId(req.params.assignmentId)); res.status(204).end(); };
