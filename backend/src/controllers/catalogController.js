import * as catalog from '../services/catalogService.js';
import * as busqueda from '../services/catalogSearchService.js';

// Parte J2: catálogo público, fichas de cursos y moderación.
export const list = async (req, res) => res.json(await catalog.publicList(req.validQuery));
export const detail = async (req, res) => res.json({ data: await catalog.publicDetail(req.user || null, req.params.listingId) });
export const enroll = async (req, res) => res.status(201).json({ data: await catalog.enroll(req.user, req.params.listingId) });
export const leave = async (req, res) => { await catalog.leave(req.user, req.params.courseId); res.status(204).end(); };
export const setAudience = async (req, res) => res.json({ data: await catalog.setAudience(req.user, req.params.courseId, req.body.audience) });
export const getListing = async (req, res) => res.json({ data: await catalog.getListing(req.user, req.params.courseId) });
export const saveListing = async (req, res) => res.json({ data: await catalog.saveListing(req.user, req.params.courseId, req.body) });
export const submitListing = async (req, res) => res.json({ data: await catalog.submitListing(req.user, req.params.courseId) });
export const reviewListing = async (req, res) => res.json({ data: await catalog.reviewListing(req.user, req.params.courseId, req.body) });
export const institutionListings = async (req, res) => res.json({ data: await catalog.institutionListings(req.user, req.validQuery) });
export const platformListings = async (req, res) => res.json({ data: await catalog.platformListings(req.validQuery) });
export const moderate = async (req, res) => res.json({ data: await catalog.moderate(req.user, req.params.listingId, req.body) });

// Parte J4: búsqueda inteligente, intereses y recomendaciones.
export const search = async (req, res) => res.json({ data: await busqueda.search(req.user || null, req.validQuery) });
export const getInterests = async (req, res) => res.json({ data: await busqueda.getInterests(req.user) });
export const setInterests = async (req, res) => res.json({ data: await busqueda.setInterests(req.user, req.body.interests) });
export const recommendations = async (req, res) => res.json({ data: await busqueda.recommendations(req.user) });
export const searchMisses = async (req, res) => res.json({ data: await busqueda.searchMisses() });

