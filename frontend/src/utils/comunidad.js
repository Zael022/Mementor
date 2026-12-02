// Textos y utilidades compartidas de la retroalimentación, los foros y las alertas (Parte C).

export const CATEGORIAS_RETRO = [
  ['not_understood', 'No entendí una parte'],
  ['pace_fast', 'El ritmo fue muy rápido'],
  ['pace_slow', 'El ritmo fue muy lento'],
  ['av_problems', 'Problemas de audio o video'],
  ['more_examples', 'Faltaron ejemplos'],
  ['liked', 'Me gustó'],
  ['other', 'Otro'],
];
export const NOMBRE_RETRO = Object.fromEntries(CATEGORIAS_RETRO);

export const CATEGORIAS_ALERTA = [
  ['harassment', 'Acoso o bullying'],
  ['threat_violence', 'Amenazas o violencia'],
  ['discrimination', 'Discriminación'],
  ['sexual', 'Contenido sexual'],
  ['self_harm', 'Riesgo de autolesión'],
  ['personal_data', 'Exposición de datos personales'],
  ['academic_fraud', 'Fraude académico organizado'],
  ['other', 'Otro'],
];

export const REGLAS_FORO = [
  'Trata a todas las personas con respeto, aunque no estés de acuerdo.',
  'No compartas datos personales tuyos ni de otras personas (teléfonos, cédulas, correos, direcciones).',
  'Nada de acoso, burlas, amenazas ni discriminación.',
  'No compartas respuestas de evaluaciones ni organices trampas.',
  'Si ves algo que te preocupa, usa «Reportar»: lo revisa la dirección de tu institución.',
];

// «12:30» o «1:02:03» → segundos; null si no es válido.
export function aSegundos(texto) {
  const partes = String(texto).trim().split(':');
  if (partes.length < 2 || partes.length > 3 || partes.some((parte) => !/^\d{1,2}$/.test(parte))) return null;
  const numeros = partes.map(Number);
  if (numeros.slice(1).some((valor) => valor > 59)) return null;
  return numeros.reduce((total, valor) => total * 60 + valor, 0);
}

// Segundos → «12:30» (o «1:02:03» si pasa de una hora).
export function aMinuto(segundos) {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = String(segundos % 60).padStart(2, '0');
  return horas ? `${horas}:${String(minutos).padStart(2, '0')}:${resto}` : `${minutos}:${resto}`;
}
