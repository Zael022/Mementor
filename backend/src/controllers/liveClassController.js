import * as liveClass from '../services/liveClassService.js';
import { readId } from '../utils/http.js';

// Enlace de invitados, entrada pública por enlace y chat de la clase en vivo.
const sessionId = (req) => readId(req.params.sessionId);
const accesoInvitado = (req) => req.get('x-invitado');

export async function getGuestLink(req, res) {
  res.json({ data: await liveClass.getGuestLink(req.user, sessionId(req)) });
}

export async function renewGuestLink(req, res) {
  res.json({ data: await liveClass.renewGuestLink(req.user, sessionId(req)) });
}

export async function disableGuestLink(req, res) {
  res.json({ data: await liveClass.disableGuestLink(req.user, sessionId(req)) });
}

export async function removeGuest(req, res) {
  res.json({ data: await liveClass.removeGuest(req.user, sessionId(req), readId(req.params.guestId)) });
}

export async function guestInvitation(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await liveClass.guestInvitation(req.params.token) });
}

export async function joinAsGuest(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await liveClass.joinAsGuest(req.params.token, req.body.name, accesoInvitado(req)) });
}

export async function listChat(req, res) {
  res.json({ data: await liveClass.listChat(req.user, sessionId(req), req.query.after) });
}

export async function postChat(req, res) {
  res.status(201).json({ data: await liveClass.postChat(req.user, sessionId(req), req.body.body) });
}

export async function attendChat(req, res) {
  res.json({ data: await liveClass.attendChat(req.user, sessionId(req), req.body) });
}

export async function listGuestChat(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await liveClass.listGuestChat(accesoInvitado(req), req.query.after) });
}

export async function postGuestChat(req, res) {
  res.status(201).json({ data: await liveClass.postGuestChat(accesoInvitado(req), req.body.body) });
}
