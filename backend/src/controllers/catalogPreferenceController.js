import * as preferences from '../services/catalogPreferenceService.js';

export async function get(req, res) {
  res.json({ data: await preferences.getCatalogPreferences(req.user) });
}

export async function save(req, res) {
  res.json({ data: await preferences.saveCatalogPreferences(req.user, req.body) });
}

export async function skip(req, res) {
  res.json({ data: await preferences.skipCatalogPreferences(req.user) });
}

export async function recommendations(req, res) {
  res.json({ data: await preferences.recommendationsFor(req.user, req.validQuery) });
}
