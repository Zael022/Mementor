// Reglas del control de salida de pestaña (Parte H), compartidas por la evaluación y el servicio de salidas.

// Escala por defecto («media»): advertencia, −5 %, −10 % y a la cuarta se finaliza.
export const ESCALA_MEDIA = [{ type: 'warning' }, { type: 'penalty', pct: 5 }, { type: 'penalty', pct: 10 }, { type: 'finish' }];

export function escalaDe(assessment) {
  return Array.isArray(assessment.exitScale) && assessment.exitScale.length ? assessment.exitScale : ESCALA_MEDIA;
}

// Número de la salida que finaliza el examen (o null si el modo no finaliza).
export function limiteDe(assessment) {
  if (assessment.exitMode !== 'penalize_finish') return null;
  const indice = escalaDe(assessment).findIndex((paso) => paso.type === 'finish');
  return indice === -1 ? null : indice + 1;
}

// Consecuencia de la salida número `n` que cuenta. Más allá de la escala se repite el último paso.
export function pasoDe(assessment, n) {
  const escala = escalaDe(assessment);
  const paso = escala[Math.min(n, escala.length) - 1];
  if (assessment.exitMode === 'log' || !paso) return { consequence: 'none', pct: 0 };
  if (paso.type === 'finish') return assessment.exitMode === 'penalize_finish' ? { consequence: 'finish', pct: 0 } : { consequence: 'warning', pct: 0 };
  if (paso.type === 'penalty') return { consequence: 'penalty', pct: Number(paso.pct) };
  return { consequence: 'warning', pct: 0 };
}

// Reglas en lenguaje claro para mostrarlas antes de empezar.
export function reglasDeSalida(assessment) {
  if (!assessment.exitMode || assessment.exitMode === 'off') return { mode: 'off' };
  const escala = escalaDe(assessment);
  const pasos = assessment.exitMode === 'log'
    ? []
    : escala.map((paso, indice) => {
      const numero = `${indice + 1}.ª salida`;
      if (paso.type === 'penalty') return `${numero}: se descuenta el ${paso.pct} % de tu nota.`;
      if (paso.type === 'finish') return assessment.exitMode === 'penalize_finish' ? `${numero}: el examen se finaliza y se entrega con lo que respondiste.` : `${numero}: advertencia.`;
      return `${numero}: solo una advertencia.`;
    });
  return {
    mode: assessment.exitMode,
    toleranceSeconds: assessment.exitToleranceSeconds,
    fullscreen: assessment.exitFullscreen,
    penaltyCapPct: assessment.exitPenaltyCapPct,
    scale: escala,
    limit: limiteDe(assessment),
    steps: pasos,
    summary: [
      `Cuenta como salida cambiar de pestaña o de ventana${assessment.exitFullscreen ? ' o salir de la pantalla completa' : ''} durante ${assessment.exitToleranceSeconds} segundos o más.`,
      'Perder la conexión a internet no cuenta como salida.',
      assessment.exitMode === 'log' ? 'Tu docente verá las salidas, pero no tienen consecuencias.' : `La penalización total nunca supera el ${assessment.exitPenaltyCapPct} % de tu nota.`,
      'Tu docente revisa cada caso y puede anular una penalización. Puedes escribir una justificación en tu resultado.',
    ],
  };
}

// Salidas de un intento tal como las ven el docente y el estudiante (la pérdida de conexión va aparte).
const salidaDto = (fila) => ({
  id: fila.id, kind: fila.kind, startedAt: fila.startedAt, durationSeconds: fila.durationSeconds, counted: fila.counted,
  notCountedReason: fila.notCountedReason, consequence: fila.consequence, penaltyPct: Number(fila.penaltyPct),
  voided: Boolean(fila.voidedAt), voidReason: fila.voidReason,
});

export function resumenSalidas(attempt, exits) {
  return {
    penaltyPct: Number(attempt.penaltyPct ?? 0),
    finalScorePct: attempt.finalScorePct != null ? Number(attempt.finalScorePct) : null,
    finishedByExits: Boolean(attempt.finishedByExits),
    justification: attempt.exitJustification ?? null,
    confirmedAt: attempt.exitsConfirmedAt ?? null,
    exits: exits.filter((fila) => fila.kind !== 'offline').map(salidaDto),
    connectionGaps: exits.filter((fila) => fila.kind === 'offline').map(salidaDto),
  };
}
