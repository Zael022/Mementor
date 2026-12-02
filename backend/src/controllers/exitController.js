import * as exitControl from '../services/exitControlService.js';
import { readId } from '../utils/http.js';

// Control de salida de pestaña en evaluaciones (Parte H).
const enviar = (res, data) => res.json({ data });

export const updateConfig = async (req, res) => enviar(res, await exitControl.updateExitConfig(req.user, readId(req.params.assessmentId), req.body));
export const exemptions = async (req, res) => enviar(res, await exitControl.listExemptions(req.user, readId(req.params.assessmentId)));
export const setExemption = async (req, res) => enviar(res, await exitControl.setExemption(req.user, readId(req.params.assessmentId), readId(req.params.studentId), req.body));
export const removeExemption = async (req, res) => enviar(res, await exitControl.removeExemption(req.user, readId(req.params.assessmentId), readId(req.params.studentId)));
export const report = async (req, res) => enviar(res, await exitControl.exitReport(req.user, readId(req.params.assessmentId)));
export const state = async (req, res) => enviar(res, await exitControl.attemptState(req.user, readId(req.params.attemptId)));
export const exit = async (req, res) => enviar(res, await exitControl.reportExit(req.user, readId(req.params.attemptId), req.body));
export const beat = async (req, res) => enviar(res, await exitControl.beat(req.user, readId(req.params.attemptId), req.body));
export const draft = async (req, res) => enviar(res, await exitControl.saveDraft(req.user, readId(req.params.attemptId), req.body));
export const justify = async (req, res) => enviar(res, await exitControl.justify(req.user, readId(req.params.attemptId), req.body));
export const voidExit = async (req, res) => enviar(res, await exitControl.voidExit(req.user, readId(req.params.exitId), req.body));
export const reopen = async (req, res) => enviar(res, await exitControl.reopenAttempt(req.user, readId(req.params.attemptId), req.body));
export const confirm = async (req, res) => enviar(res, await exitControl.confirmExits(req.user, readId(req.params.attemptId), req.body));
