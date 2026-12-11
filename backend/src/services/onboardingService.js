import { OnboardingState, User } from '../models/index.js';
import { forbidden, invalid } from '../utils/AppError.js';
import { clock } from '../utils/clock.js';

// Fase 5a (23): recorrido de bienvenida del aprendiz. El estado vive en el servidor por persona, recorrido
// y versión, así que sirve en cualquier dispositivo. Solo se abre solo una vez, en cuentas nuevas.
export const RECORRIDO_APRENDIZ = { key: 'learner_welcome', version: 1, steps: 9 };
// Solo se abre solo en cuentas nuevas (creadas en los últimos días); a las demás se les ofrece, sin abrirse.
export const DIAS_CUENTA_NUEVA = 14;
const esCuentaNueva = (creada) => clock.now().getTime() - new Date(creada).getTime() <= DIAS_CUENTA_NUEVA * 24 * 3600 * 1000;

const dto = (estado, abrirSolo) => ({
  tourKey: RECORRIDO_APRENDIZ.key, version: RECORRIDO_APRENDIZ.version, steps: RECORRIDO_APRENDIZ.steps,
  status: estado?.status ?? 'not_started', step: estado?.step ?? 0,
  // Un recorrido completado de una versión anterior no se repite solo: queda la opción de verlo.
  seenVersion: estado?.version ?? null, autoStart: abrirSolo,
});

function soloAprendiz(user) {
  if (user.role !== 'learner') throw forbidden('El recorrido de bienvenida es para aprendices.');
}

export async function estado(user) {
  if (user.role !== 'learner') return { ...dto(null, false), status: 'not_applicable' };
  const fila = await OnboardingState.findOne({ where: { userId: user.id, tourKey: RECORRIDO_APRENDIZ.key } });
  const cuenta = fila ? null : await User.findByPk(user.id, { attributes: ['id', 'createdAt'] });
  // Sin registro: solo se abre en cuentas nuevas. «En curso» (se salió a mitad o lo reinició) se retoma; «en pausa» espera a que lo pida.
  return dto(fila, fila ? fila.status === 'in_progress' : esCuentaNueva(cuenta.createdAt));
}

// Avanza, pausa, salta o termina. El paso se recorta al número de pasos de la versión.
// Avanzar deja «en curso»; cerrar con Escape o «Pausar» deja «en pausa».
export async function actualizar(user, { status, step }) {
  soloAprendiz(user);
  if (!['in_progress', 'paused', 'completed', 'skipped'].includes(status)) throw invalid('Estado del recorrido no válido.');
  const paso = Math.min(Math.max(0, Number(step) || 0), RECORRIDO_APRENDIZ.steps - 1);
  const terminado = ['completed', 'skipped'].includes(status);
  const valores = { status, step: paso, version: RECORRIDO_APRENDIZ.version, finishedAt: terminado ? clock.now() : null };
  const [fila] = await OnboardingState.findOrCreate({ where: { userId: user.id, tourKey: RECORRIDO_APRENDIZ.key }, defaults: valores });
  await fila.update(valores);
  return dto(fila, false);
}

// Reiniciar desde Configuración: vuelve al primer paso y se abre en la página principal.
export async function reiniciar(user) {
  soloAprendiz(user);
  const valores = { status: 'in_progress', step: 0, version: RECORRIDO_APRENDIZ.version, finishedAt: null };
  const [fila] = await OnboardingState.findOrCreate({ where: { userId: user.id, tourKey: RECORRIDO_APRENDIZ.key }, defaults: valores });
  await fila.update(valores);
  return dto(fila, true);
}
