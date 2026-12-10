import * as reuniones from '../services/meetingService.js';
import { videoPropioDisponible } from '../services/videoService.js';
import { readId } from '../utils/http.js';

// Fase 6: historial de reuniones y apuntes privados por clase. Siempre sobre la persona de la sesión.
const ok = (res, data, status = 200) => res.status(status).json({ data });

export const myMeetings = async (req, res) => ok(res, await reuniones.misReuniones(req.user, req.validQuery));
export const myNote = async (req, res) => ok(res, await reuniones.verApunteClase(req.user, readId(req.params.sessionId)));
export const saveMyNote = async (req, res) => ok(res, await reuniones.guardarApunteClase(req.user, readId(req.params.sessionId), req.body));
export const deleteMyNote = async (req, res) => {
  await reuniones.borrarApunteClase(req.user, readId(req.params.sessionId));
  res.status(204).end();
};
export const videoStatus = async (req, res) => ok(res, { available: await videoPropioDisponible(req.user) });
