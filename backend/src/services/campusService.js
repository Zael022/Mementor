import path from 'node:path';
import { Op } from 'sequelize';
import { Campus, CampusBuilding, ClassSession, Classroom, Course, sequelize } from '../models/index.js';
import { placeContentType, placeDir } from '../middlewares/upload.js';
import { conflict, forbidden, invalid, notFound } from '../utils/AppError.js';
import { matchesSignature } from '../utils/fileSignature.js';
import { recordAudit } from './auditService.js';
import { discardUpload, persistUpload, readStored, removeStored } from './fileStore.js';

// Sedes físicas, edificios y aulas (Parte E). Las gestiona la administración de la institución;
// todas las personas de la institución las ven para saber dónde es cada clase presencial.
// MENTOR nunca guarda ni recibe la ubicación de la persona: «Cómo llegar» abre la app de mapas con el destino.

const NOMBRE_FOTO = /^[0-9a-f]{32}\.(png|jpe?g|webp)$/;

function exigirInstitucion(user) {
  if (!user.institutionId) throw forbidden('Las sedes pertenecen a una institución.');
}

function exigirAdmin(user) {
  if (user.role !== 'institution_admin') throw forbidden('Solo la administración de la institución gestiona las sedes.');
}

// Aula con su edificio y su sede, para mostrar dónde es una clase.
export const INCLUIR_AULA = {
  model: Classroom, as: 'classroom', required: false,
  include: [{ model: Campus, as: 'campus' }, { model: CampusBuilding, as: 'building', required: false }],
};

const numero = (valor) => (valor == null ? null : Number(valor));
const accesibilidad = (edificio) => ({ ramp: edificio.hasRamp, elevator: edificio.hasElevator, accessibleRestroom: edificio.hasAccessibleRestroom });

export function campusDto(sede) {
  return {
    id: sede.id, name: sede.name, address: sede.address, latitude: numero(sede.latitude), longitude: numero(sede.longitude),
    openingHours: sede.openingHours, phone: sede.phone, accessNotes: sede.accessNotes, directions: sede.directions,
    photoUrl: sede.photoStoredName ? `/api/v1/campuses/${sede.id}/photo` : null,
  };
}

function edificioDto(edificio) {
  return {
    id: edificio.id, campusId: edificio.campusId, name: edificio.name, latitude: numero(edificio.latitude), longitude: numero(edificio.longitude),
    directions: edificio.directions, accessibility: accesibilidad(edificio),
    photoUrl: edificio.photoStoredName ? `/api/v1/campus-buildings/${edificio.id}/photo` : null,
  };
}

const aulaDto = (aula) => ({ id: aula.id, campusId: aula.campusId, buildingId: aula.buildingId, name: aula.name, floor: aula.floor, capacity: aula.capacity, directions: aula.directions });

// Ubicación de una clase presencial: aula, edificio y sede, con el punto más preciso disponible para el mapa.
export function ubicacionDto(aula) {
  if (!aula?.campus?.id) return null;
  const edificio = aula.building?.id ? aula.building : null;
  const conPunto = edificio?.latitude != null && edificio?.longitude != null;
  return {
    classroom: aulaDto(aula),
    building: edificio ? edificioDto(edificio) : null,
    campus: campusDto(aula.campus),
    point: conPunto ? { latitude: numero(edificio.latitude), longitude: numero(edificio.longitude) } : { latitude: numero(aula.campus.latitude), longitude: numero(aula.campus.longitude) },
    label: [aula.name, edificio?.name, aula.campus.name].filter(Boolean).join(' · '),
  };
}

// Todas las sedes de la institución con sus edificios y aulas.
export async function listCampuses(user) {
  exigirInstitucion(user);
  const sedes = await Campus.findAll({
    where: { institutionId: user.institutionId },
    include: [{ model: CampusBuilding, as: 'buildings' }, { model: Classroom, as: 'classrooms' }],
    order: [['name', 'ASC'], [{ model: CampusBuilding, as: 'buildings' }, 'name', 'ASC'], [{ model: Classroom, as: 'classrooms' }, 'name', 'ASC']],
  });
  return sedes.map((sede) => ({
    ...campusDto(sede),
    buildings: sede.buildings.map(edificioDto),
    classrooms: sede.classrooms.map(aulaDto),
  }));
}

async function cargarSede(user, campusId, { admin = false } = {}) {
  exigirInstitucion(user);
  if (admin) exigirAdmin(user);
  const sede = campusId ? await Campus.findByPk(campusId) : null;
  // Una sede de otra institución se trata como inexistente.
  if (!sede || sede.institutionId !== user.institutionId) throw notFound('Sede no encontrada.');
  return sede;
}

async function cargarEdificio(user, buildingId, opciones) {
  const edificio = buildingId ? await CampusBuilding.findByPk(buildingId) : null;
  if (!edificio) throw notFound('Edificio no encontrado.');
  const sede = await cargarSede(user, edificio.campusId, opciones);
  return { edificio, sede };
}

async function cargarAula(user, classroomId, opciones) {
  const aula = classroomId ? await Classroom.findByPk(classroomId) : null;
  if (!aula) throw notFound('Aula no encontrada.');
  const sede = await cargarSede(user, aula.campusId, opciones);
  return { aula, sede };
}

function unico(error, mensaje) {
  if (error?.name === 'SequelizeUniqueConstraintError') throw conflict('DUPLICATE_NAME', mensaje);
  throw error;
}

export async function createCampus(user, datos) {
  exigirInstitucion(user);
  exigirAdmin(user);
  const sede = await Campus.create({ ...datos, institutionId: user.institutionId }).catch((error) => unico(error, 'Ya existe una sede con ese nombre.'));
  await recordAudit({ actor: user, action: 'campus.created', resourceType: 'campus', resourceId: sede.id });
  return campusDto(sede);
}

export async function updateCampus(user, campusId, datos) {
  const sede = await cargarSede(user, campusId, { admin: true });
  await sede.update(datos).catch((error) => unico(error, 'Ya existe una sede con ese nombre.'));
  await recordAudit({ actor: user, action: 'campus.updated', resourceType: 'campus', resourceId: sede.id });
  return campusDto(sede);
}

// No se borra un lugar con clases presenciales próximas: primero hay que moverlas.
async function exigirSinClasesProximas(where) {
  const aulas = (await Classroom.findAll({ where, attributes: ['id'] })).map((fila) => fila.id);
  if (!aulas.length) return;
  const proximas = await ClassSession.count({ where: { classroomId: aulas, status: 'scheduled', startsAt: { [Op.gte]: new Date() } } });
  if (proximas) throw conflict('PLACE_IN_USE', `Hay ${proximas} ${proximas === 1 ? 'clase próxima' : 'clases próximas'} en este lugar. Cámbialas de aula antes de borrarlo.`);
}

export async function deleteCampus(user, campusId) {
  const sede = await cargarSede(user, campusId, { admin: true });
  await exigirSinClasesProximas({ campusId: sede.id });
  const fotos = [sede.photoStoredName, ...(await CampusBuilding.findAll({ where: { campusId: sede.id }, attributes: ['photoStoredName'] })).map((fila) => fila.photoStoredName)].filter(Boolean);
  await sequelize.transaction(async (transaction) => {
    await sede.destroy({ transaction });
    await recordAudit({ actor: user, action: 'campus.deleted', resourceType: 'campus', resourceId: sede.id, transaction });
  });
  await Promise.all(fotos.map((nombre) => removeStored('places', nombre).catch(() => {})));
  return { deleted: true };
}

export async function createBuilding(user, campusId, datos) {
  const sede = await cargarSede(user, campusId, { admin: true });
  const edificio = await CampusBuilding.create({ ...datos, campusId: sede.id }).catch((error) => unico(error, 'Ya existe un edificio con ese nombre en la sede.'));
  return edificioDto(edificio);
}

export async function updateBuilding(user, buildingId, datos) {
  const { edificio } = await cargarEdificio(user, buildingId, { admin: true });
  await edificio.update(datos).catch((error) => unico(error, 'Ya existe un edificio con ese nombre en la sede.'));
  return edificioDto(edificio);
}

export async function deleteBuilding(user, buildingId) {
  const { edificio } = await cargarEdificio(user, buildingId, { admin: true });
  await exigirSinClasesProximas({ buildingId: edificio.id });
  const foto = edificio.photoStoredName;
  // Sus aulas quedan en la sede, sin edificio.
  await sequelize.transaction(async (transaction) => {
    await Classroom.update({ buildingId: null }, { where: { buildingId: edificio.id }, transaction });
    await edificio.destroy({ transaction });
  });
  if (foto) await removeStored('places', foto).catch(() => {});
  return { deleted: true };
}

async function exigirEdificioDeSede(buildingId, campusId) {
  if (!buildingId) return;
  const edificio = await CampusBuilding.findByPk(buildingId, { attributes: ['campusId'] });
  if (!edificio || edificio.campusId !== campusId) throw invalid('El edificio no pertenece a esta sede.');
}

export async function createClassroom(user, campusId, datos) {
  const sede = await cargarSede(user, campusId, { admin: true });
  await exigirEdificioDeSede(datos.buildingId, sede.id);
  const aula = await Classroom.create({ ...datos, buildingId: datos.buildingId || null, campusId: sede.id }).catch((error) => unico(error, 'Ya existe un aula con ese nombre en ese lugar.'));
  return aulaDto(aula);
}

export async function updateClassroom(user, classroomId, datos) {
  const { aula, sede } = await cargarAula(user, classroomId, { admin: true });
  if (datos.buildingId !== undefined) await exigirEdificioDeSede(datos.buildingId, sede.id);
  await aula.update(datos).catch((error) => unico(error, 'Ya existe un aula con ese nombre en ese lugar.'));
  return aulaDto(aula);
}

export async function deleteClassroom(user, classroomId) {
  const { aula } = await cargarAula(user, classroomId, { admin: true });
  await exigirSinClasesProximas({ id: aula.id });
  await aula.destroy();
  return { deleted: true };
}

// Aula elegida para una clase: debe ser de la misma institución que el curso.
export async function exigirAulaDelCurso(classroomId, courseId) {
  const aula = await Classroom.findByPk(classroomId, { include: [{ model: Campus, as: 'campus', attributes: ['institutionId'] }] });
  const curso = await Course.findByPk(courseId, { attributes: ['institutionId'] });
  if (!aula || !curso || aula.campus.institutionId !== curso.institutionId) throw invalid('Elige un aula de una sede de tu institución.');
  return aula;
}

// Fotos opcionales de la entrada de una sede o de un edificio.
async function guardarFoto(registro, file) {
  if (!file) throw invalid(`Elige una imagen PNG, JPG o WebP de hasta 3 MB.`);
  if (!(await matchesSignature(path.join(placeDir(), file.filename), path.extname(file.filename)))) {
    await discardUpload('places', file.filename);
    throw invalid('El archivo no es una imagen PNG, JPG o WebP válida.');
  }
  const anterior = registro.photoStoredName;
  try {
    await persistUpload('places', file.filename);
    await registro.update({ photoStoredName: file.filename, photoFileName: String(file.originalname).slice(0, 255) });
  } catch (error) {
    await discardUpload('places', file.filename);
    throw error;
  }
  if (anterior && NOMBRE_FOTO.test(anterior)) await removeStored('places', anterior).catch(() => {});
}

async function quitarFoto(registro) {
  const anterior = registro.photoStoredName;
  await registro.update({ photoStoredName: null, photoFileName: null });
  if (anterior && NOMBRE_FOTO.test(anterior)) await removeStored('places', anterior).catch(() => {});
}

async function leerFoto(registro) {
  if (!registro.photoStoredName || !NOMBRE_FOTO.test(registro.photoStoredName)) throw notFound('Foto no encontrada.');
  return { buffer: await readStored('places', registro.photoStoredName), contentType: placeContentType(registro.photoStoredName) };
}

export async function setCampusPhoto(user, campusId, file) {
  let sede;
  try { sede = await cargarSede(user, campusId, { admin: true }); } catch (error) { if (file) await discardUpload('places', file.filename); throw error; }
  await guardarFoto(sede, file);
  return campusDto(sede);
}
export async function removeCampusPhoto(user, campusId) {
  const sede = await cargarSede(user, campusId, { admin: true });
  await quitarFoto(sede);
  return campusDto(sede);
}
export async function campusPhoto(user, campusId) {
  return leerFoto(await cargarSede(user, campusId));
}
export async function setBuildingPhoto(user, buildingId, file) {
  let edificio;
  try { ({ edificio } = await cargarEdificio(user, buildingId, { admin: true })); } catch (error) { if (file) await discardUpload('places', file.filename); throw error; }
  await guardarFoto(edificio, file);
  return edificioDto(edificio);
}
export async function removeBuildingPhoto(user, buildingId) {
  const { edificio } = await cargarEdificio(user, buildingId, { admin: true });
  await quitarFoto(edificio);
  return edificioDto(edificio);
}
export async function buildingPhoto(user, buildingId) {
  const { edificio } = await cargarEdificio(user, buildingId);
  return leerFoto(edificio);
}
