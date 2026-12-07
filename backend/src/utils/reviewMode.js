// Los perfiles de revisión solo se habilitan de forma explícita en una base de pruebas aislada.
export function reviewModeEnabled() {
  if (process.env.NODE_ENV !== 'test' || process.env.REVIEW_MODE !== 'on') return false;
  let nombre = process.env.TEST_DB_NAME || '';
  if (process.env.TEST_DATABASE_URL) {
    try { nombre = decodeURIComponent(new URL(process.env.TEST_DATABASE_URL).pathname.slice(1)); } catch { return false; }
  }
  return /_(test|e2e)$/.test(nombre);
}
