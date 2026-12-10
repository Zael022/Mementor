import * as globalSearchService from '../services/globalSearchService.js';

// Búsqueda global de la cabecera.
export async function search(req, res) {
  res.json({ data: await globalSearchService.searchEverything(req.user, req.validQuery) });
}
