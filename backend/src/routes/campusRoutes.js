import { Router } from 'express';
import * as campus from '../controllers/campusController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { limiter, validateBody } from '../middlewares/common.js';
import { receivePlacePhoto } from '../middlewares/upload.js';
import {
  buildingSchema, buildingUpdateSchema, campusSchema, campusUpdateSchema, classroomSchema, classroomUpdateSchema,
} from '../validators/schemas.js';

// Parte E. Leer: cualquier persona de la institución. Gestionar: solo institution_admin (validado también en el servicio).
const router = Router();
const admin = requireRole('institution_admin');
const fotos = limiter({ name: 'fotos-sedes', windowMinutes: 10, max: 30, key: (req) => req.user?.id ?? req.ip });

router.get('/campuses', requireAuth, campus.list);
router.post('/campuses', admin, validateBody(campusSchema), campus.create);
router.patch('/campuses/:campusId', admin, validateBody(campusUpdateSchema), campus.update);
router.delete('/campuses/:campusId', admin, campus.remove);
router.get('/campuses/:campusId/photo', requireAuth, campus.campusPhoto);
router.post('/campuses/:campusId/photo', admin, fotos, receivePlacePhoto, campus.setCampusPhoto);
router.delete('/campuses/:campusId/photo', admin, campus.removeCampusPhoto);

router.post('/campuses/:campusId/buildings', admin, validateBody(buildingSchema), campus.createBuilding);
router.patch('/campus-buildings/:buildingId', admin, validateBody(buildingUpdateSchema), campus.updateBuilding);
router.delete('/campus-buildings/:buildingId', admin, campus.removeBuilding);
router.get('/campus-buildings/:buildingId/photo', requireAuth, campus.buildingPhoto);
router.post('/campus-buildings/:buildingId/photo', admin, fotos, receivePlacePhoto, campus.setBuildingPhoto);
router.delete('/campus-buildings/:buildingId/photo', admin, campus.removeBuildingPhoto);

router.post('/campuses/:campusId/classrooms', admin, validateBody(classroomSchema), campus.createClassroom);
router.patch('/classrooms/:classroomId', admin, validateBody(classroomUpdateSchema), campus.updateClassroom);
router.delete('/classrooms/:classroomId', admin, campus.removeClassroom);

export default router;
