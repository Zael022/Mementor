import { Op } from 'sequelize';
import { NotificationOutbox, sequelize } from '../models/index.js';
import { readRagConfig } from '../config/rag.js';
import { clock } from '../utils/clock.js';
import { metricsSnapshot } from '../utils/requestMetrics.js';
import { readAiConfig } from './aiProvider.js';
import { readStorageConfig } from './fileStore.js';
import { isMailConfigured } from './mailService.js';

// Salud del sistema (componente 31) para quien opera la plataforma.
// Estados: ok, degraded (funciona con problemas), down (no responde) y unknown (no se puede comprobar sin gastar
// o sin acceso: por ejemplo, el proveedor de IA no se llama solo para revisarlo). Nunca devuelve claves.
const ORDEN = { ok: 0, unknown: 0, degraded: 1, down: 2 };

async function revisarBase() {
  const inicio = Date.now();
  try {
    await sequelize.authenticate();
    const ms = Date.now() - inicio;
    return { key: 'database', name: 'Base de datos', status: ms > 1000 ? 'degraded' : 'ok', latencyMs: ms, detail: sequelize.getDialect() === 'postgres' ? 'PostgreSQL' : 'MySQL' };
  } catch {
    return { key: 'database', name: 'Base de datos', status: 'down', detail: 'No responde.' };
  }
}

function configurado(key, name, config, sinComprobar) {
  if (!config.configured) return { key, name, status: 'degraded', detail: config.reason || 'Sin configurar.' };
  return { key, name, status: 'unknown', detail: sinComprobar };
}

async function revisarCorreo() {
  if (!isMailConfigured()) return { key: 'mail', name: 'Correo', status: 'degraded', detail: 'El correo no está configurado: los avisos se guardan sin enviar.' };
  try {
    const hace = new Date(clock.now().getTime() - 3600000);
    const [fallidos, atrasados] = await Promise.all([
      NotificationOutbox.count({ where: { status: 'failed', updatedAt: { [Op.gte]: hace } } }),
      NotificationOutbox.count({ where: { status: 'pending', availableAt: { [Op.lt]: new Date(clock.now().getTime() - 15 * 60000) } } }),
    ]);
    if (fallidos || atrasados > 20) return { key: 'mail', name: 'Correo', status: 'degraded', detail: `${fallidos} envíos fallidos en la última hora; ${atrasados} avisos atrasados.` };
    return { key: 'mail', name: 'Correo', status: 'ok', detail: 'Sin fallos en la última hora.' };
  } catch {
    return { key: 'mail', name: 'Correo', status: 'unknown', detail: 'No se pudo leer la cola de avisos.' };
  }
}

function revisarApi() {
  const metricas = metricsSnapshot();
  const { total, status5xx } = metricas.requests;
  const tasa = total ? status5xx / total : 0;
  const status = total < 20 ? 'ok' : tasa > 0.05 ? 'degraded' : 'ok';
  return {
    key: 'api', name: 'API (esta instancia)', status,
    detail: `${total} solicitudes, ${status5xx} errores 5xx; p95 ${metricas.latencyMs.p95 ?? '—'} ms.`,
    metrics: metricas,
  };
}

export async function saludDelSistema() {
  const servicios = [
    revisarApi(),
    await revisarBase(),
    configurado('ai', 'Proveedor de IA', readAiConfig(), 'Configurado. No se llama al modelo solo para revisarlo (tendría costo).'),
    configurado('retrieval', 'Búsqueda de fuentes del tutor', readRagConfig(), 'Configurada. Se comprueba al indexar o consultar.'),
    configurado('files', 'Archivos', readStorageConfig(), 'Configurado. Se comprueba al subir o descargar.'),
    await revisarCorreo(),
  ];
  const peor = servicios.reduce((actual, servicio) => (ORDEN[servicio.status] > ORDEN[actual] ? servicio.status : actual), 'ok');
  return { status: peor, checkedAt: clock.now().toISOString(), uptimeSeconds: Math.round(process.uptime()), services: servicios };
}
