import * as activityService from '../services/activityService.js';
import { readId } from '../utils/http.js';

// Indicadores de dedicación (Parte B).
export async function heartbeat(req, res) {
  res.json({ data: await activityService.heartbeat(req.user, req.body) });
}

export async function mine(req, res) {
  res.json({ data: await activityService.myActivity(req.user, readId(req.params.courseId)) });
}

export async function student(req, res) {
  res.json({ data: await activityService.studentActivity(req.user, readId(req.params.courseId), readId(req.params.studentId)) });
}

export async function overview(req, res) {
  res.json({ data: await activityService.courseOverview(req.user, readId(req.params.courseId)) });
}

export async function csv(req, res) {
  const texto = await activityService.courseCsv(req.user, readId(req.params.courseId));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="dedicacion-curso-${readId(req.params.courseId)}.csv"`);
  res.send(texto);
}

export async function aggregates(req, res) {
  res.json({ data: await activityService.institutionAggregates(req.user) });
}
