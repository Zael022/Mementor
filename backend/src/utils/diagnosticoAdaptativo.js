// Fase 5a (24): reglas explícitas del diagnóstico adaptativo del aprendiz.
// Todo es determinista: la IA solo propone el banco de preguntas; el servidor valida, elige y corrige.

export const TIPOS = ['single', 'multiple', 'true_false', 'open'];
export const PREGUNTAS_POR_DIAGNOSTICO = 8;
export const DIFICULTAD_INICIAL = { beginner: 1, intermediate: 2, advanced: 3 };
const texto = (valor, min, max) => typeof valor === 'string' && valor.trim().length >= min && valor.trim().length <= max;
const normal = (valor) => String(valor).trim().toLowerCase().replace(/\s+/g, ' ');

// Revisa que la pregunta sea coherente: tipo, opciones únicas y clave dentro del rango. Devuelve la versión limpia o null.
export function validarPregunta(pregunta) {
  if (!pregunta || !TIPOS.includes(pregunta.type)) return null;
  const dificultad = Number(pregunta.difficulty);
  if (![1, 2, 3].includes(dificultad)) return null;
  if (!texto(pregunta.skill, 2, 80) || !texto(pregunta.stem, 8, 600)) return null;
  const base = { type: pregunta.type, difficulty: dificultad, skill: pregunta.skill.trim(), stem: pregunta.stem.trim(), explanation: texto(pregunta.explanation, 1, 800) ? pregunta.explanation.trim() : null };

  if (pregunta.type === 'true_false') {
    if (typeof pregunta.answer !== 'boolean') return null;
    return { ...base, options: null, answer: pregunta.answer };
  }
  if (pregunta.type === 'open') {
    if (!texto(pregunta.answer, 3, 800)) return null;
    return { ...base, options: null, answer: pregunta.answer.trim() };
  }
  const opciones = Array.isArray(pregunta.options) ? pregunta.options : [];
  const [min, max] = pregunta.type === 'single' ? [3, 5] : [3, 6];
  if (opciones.length < min || opciones.length > max || !opciones.every((opcion) => texto(opcion, 1, 200))) return null;
  if (new Set(opciones.map(normal)).size !== opciones.length) return null;
  const limpias = opciones.map((opcion) => opcion.trim());
  if (pregunta.type === 'single') {
    if (!Number.isInteger(pregunta.answer) || pregunta.answer < 0 || pregunta.answer >= limpias.length) return null;
    return { ...base, options: limpias, answer: pregunta.answer };
  }
  const claves = Array.isArray(pregunta.answer) ? pregunta.answer : [];
  const unicas = [...new Set(claves)];
  // Varias correctas, pero nunca todas: si todas lo fueran, la pregunta no mide nada.
  if (unicas.length !== claves.length || unicas.length < 2 || unicas.length >= limpias.length) return null;
  if (!unicas.every((clave) => Number.isInteger(clave) && clave >= 0 && clave < limpias.length)) return null;
  return { ...base, options: limpias, answer: unicas.sort((a, b) => a - b) };
}

// Filtra el banco propuesto: descarta incoherentes y enunciados repetidos. Exige al menos 2 por nivel.
export function validarBanco(preguntas) {
  const vistas = new Set();
  const validas = [];
  for (const pregunta of preguntas ?? []) {
    const limpia = validarPregunta(pregunta);
    if (!limpia || vistas.has(normal(limpia.stem))) continue;
    vistas.add(normal(limpia.stem));
    validas.push(limpia);
  }
  const suficientes = [1, 2, 3].every((nivel) => validas.filter((pregunta) => pregunta.difficulty === nivel).length >= 2);
  return { validas, suficientes: suficientes && validas.length >= PREGUNTAS_POR_DIAGNOSTICO };
}

// Siguiente pregunta: una sin presentar del nivel actual; si no hay, la del nivel más cercano (primero el más fácil).
export function elegirSiguiente(pendientes, nivel) {
  const orden = [nivel, nivel - 1, nivel + 1, nivel - 2, nivel + 2].filter((valor) => valor >= 1 && valor <= 3);
  for (const valor of orden) {
    const candidata = pendientes.find((pregunta) => pregunta.difficulty === valor);
    if (candidata) return candidata;
  }
  return null;
}

// Nivel después de responder: sube con una correcta, se mantiene con una parcial y baja con una incorrecta o «No lo sé».
export function siguienteNivel(nivel, resultado) {
  if (resultado === 'correct') return Math.min(3, nivel + 1);
  if (resultado === 'partial') return nivel;
  return Math.max(1, nivel - 1);
}

// Corrige una respuesta objetiva. «No lo sé» siempre es «unknown»; las abiertas se autoevalúan aparte.
export function corregir(pregunta, respuesta) {
  if (respuesta?.dontKnow) return 'unknown';
  if (pregunta.type === 'true_false') return respuesta?.value === pregunta.answer ? 'correct' : 'incorrect';
  if (pregunta.type === 'single') return respuesta?.value === pregunta.answer ? 'correct' : 'incorrect';
  if (pregunta.type === 'multiple') {
    const elegidas = new Set(Array.isArray(respuesta?.value) ? respuesta.value : []);
    const correctas = new Set(pregunta.answer);
    const aciertos = [...elegidas].filter((valor) => correctas.has(valor)).length;
    const errores = elegidas.size - aciertos;
    if (aciertos === correctas.size && errores === 0) return 'correct';
    // Parcial: al menos la mitad de las correctas y menos errores que aciertos.
    if (aciertos * 2 >= correctas.size && errores < aciertos) return 'partial';
    return 'incorrect';
  }
  return null;
}

const PUNTOS = { correct: 1, partial: 0.5, incorrect: 0, unknown: 0 };

// Resumen por habilidad: puntaje ponderado por dificultad y nivel con reglas fijas (no es una nota).
export function resumirHabilidades(respondidas) {
  const porHabilidad = new Map();
  for (const pregunta of respondidas) {
    if (!pregunta.outcome) continue;
    const fila = porHabilidad.get(pregunta.skill) || { skill: pregunta.skill, peso: 0, puntos: 0, preguntas: 0, maxima: 0 };
    fila.peso += pregunta.difficulty;
    fila.puntos += PUNTOS[pregunta.outcome] * pregunta.difficulty;
    fila.preguntas += 1;
    if (PUNTOS[pregunta.outcome] > 0) fila.maxima = Math.max(fila.maxima, pregunta.difficulty);
    porHabilidad.set(pregunta.skill, fila);
  }
  return [...porHabilidad.values()].map((fila) => {
    const score = Math.round((fila.puntos / fila.peso) * 100);
    // Avanzado exige acertar algo de nivel 3; intermedio, algo de nivel 2 o más.
    const level = score >= 75 && fila.maxima >= 3 ? 'advanced' : score >= 45 && fila.maxima >= 2 ? 'intermediate' : 'beginner';
    return { skill: fila.skill, score, level, questions: fila.preguntas };
  });
}
