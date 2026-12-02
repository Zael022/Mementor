import * as attendanceService from '../services/attendanceService.js';
import { readId } from '../utils/http.js';

// Asistencia y justificaciones (Parte I).
export async function roll(req, res) {
  res.json({ data: await attendanceService.getRoll(req.user, readId(req.params.courseId), req.validQuery) });
}

export async function saveRoll(req, res) {
  res.json({ data: await attendanceService.saveRoll(req.user, readId(req.params.courseId), req.body) });
}

export async function list(req, res) {
  res.json({ data: await attendanceService.listAttendance(req.user, readId(req.params.courseId), req.validQuery) });
}

export async function exportCsv(req, res) {
  const csv = await attendanceService.exportCsv(req.user, readId(req.params.courseId), req.validQuery);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="asistencia-curso-${readId(req.params.courseId)}.csv"`);
  res.send(csv);
}

export async function justify(req, res) {
  res.status(201).json({ data: await attendanceService.submitJustification(req.user, readId(req.params.recordId), { reason: req.body?.reason, file: req.file }) });
}

export async function inbox(req, res) {
  res.json({ data: await attendanceService.listJustifications(req.user, readId(req.params.courseId), req.validQuery) });
}

export async function review(req, res) {
  res.json({ data: await attendanceService.reviewJustification(req.user, readId(req.params.justificationId), req.body) });
}

// El comprobante se muestra dentro de MENTOR (inline) y nunca se guarda en caché compartida.
export async function proof(req, res) {
  const { buffer, fileName, mimeType } = await attendanceService.readProof(req.user, readId(req.params.justificationId));
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName || 'comprobante')}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(buffer);
}

export async function settings(req, res) {
  res.json({ data: await attendanceService.getSettings(req.user) });
}

export async function updateSettings(req, res) {
  res.json({ data: await attendanceService.updateSettings(req.user, req.body) });
}
