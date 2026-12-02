import * as campusService from '../services/campusService.js';
import { readId } from '../utils/http.js';

// Sedes, edificios y aulas (Parte E).
const enviar = (res, data, status = 200) => res.status(status).json({ data });

export const list = async (req, res) => enviar(res, await campusService.listCampuses(req.user));
export const create = async (req, res) => enviar(res, await campusService.createCampus(req.user, req.body), 201);
export const update = async (req, res) => enviar(res, await campusService.updateCampus(req.user, readId(req.params.campusId), req.body));
export const remove = async (req, res) => enviar(res, await campusService.deleteCampus(req.user, readId(req.params.campusId)));
export const createBuilding = async (req, res) => enviar(res, await campusService.createBuilding(req.user, readId(req.params.campusId), req.body), 201);
export const updateBuilding = async (req, res) => enviar(res, await campusService.updateBuilding(req.user, readId(req.params.buildingId), req.body));
export const removeBuilding = async (req, res) => enviar(res, await campusService.deleteBuilding(req.user, readId(req.params.buildingId)));
export const createClassroom = async (req, res) => enviar(res, await campusService.createClassroom(req.user, readId(req.params.campusId), req.body), 201);
export const updateClassroom = async (req, res) => enviar(res, await campusService.updateClassroom(req.user, readId(req.params.classroomId), req.body));
export const removeClassroom = async (req, res) => enviar(res, await campusService.deleteClassroom(req.user, readId(req.params.classroomId)));
export const setCampusPhoto = async (req, res) => enviar(res, await campusService.setCampusPhoto(req.user, readId(req.params.campusId), req.file));
export const removeCampusPhoto = async (req, res) => enviar(res, await campusService.removeCampusPhoto(req.user, readId(req.params.campusId)));
export const setBuildingPhoto = async (req, res) => enviar(res, await campusService.setBuildingPhoto(req.user, readId(req.params.buildingId), req.file));
export const removeBuildingPhoto = async (req, res) => enviar(res, await campusService.removeBuildingPhoto(req.user, readId(req.params.buildingId)));

// La foto se sirve como imagen con tipo fijo, sin poder interpretarse como página.
function enviarFoto(res, { buffer, contentType }) {
  res.set({ 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'private, max-age=3600' });
  res.send(buffer);
}
export const campusPhoto = async (req, res) => enviarFoto(res, await campusService.campusPhoto(req.user, readId(req.params.campusId)));
export const buildingPhoto = async (req, res) => enviarFoto(res, await campusService.buildingPhoto(req.user, readId(req.params.buildingId)));
