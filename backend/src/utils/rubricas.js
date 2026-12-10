// Fase 5b (42): reglas de una rúbrica analítica. Sirven igual para lo que propone la IA y lo que escribe el docente.
export const LIMITES = { criteriosMin: 2, criteriosMax: 8, nivelesMin: 2, nivelesMax: 5 };
const texto = (valor, min, max) => typeof valor === 'string' && valor.trim().length >= min && valor.trim().length <= max;

// Limpia y ordena una rúbrica (niveles del mayor al menor puntaje). Devuelve { criterios } o { error }.
export function normalizarRubrica(criterios) {
  if (!Array.isArray(criterios) || criterios.length < LIMITES.criteriosMin || criterios.length > LIMITES.criteriosMax) {
    return { error: `La rúbrica necesita entre ${LIMITES.criteriosMin} y ${LIMITES.criteriosMax} criterios.` };
  }
  const nombres = new Set();
  const limpios = [];
  for (const criterio of criterios) {
    if (!texto(criterio?.name, 2, 120)) return { error: 'Cada criterio necesita un nombre de 2 a 120 caracteres.' };
    const nombre = criterio.name.trim();
    if (nombres.has(nombre.toLowerCase())) return { error: `El criterio «${nombre}» está repetido.` };
    nombres.add(nombre.toLowerCase());
    const niveles = Array.isArray(criterio.levels) ? criterio.levels : [];
    if (niveles.length < LIMITES.nivelesMin || niveles.length > LIMITES.nivelesMax) {
      return { error: `«${nombre}» necesita entre ${LIMITES.nivelesMin} y ${LIMITES.nivelesMax} niveles.` };
    }
    const etiquetas = new Set();
    const nivelesLimpios = [];
    for (const nivel of niveles) {
      const puntos = Number(nivel?.points);
      if (!texto(nivel?.label, 1, 60) || !Number.isInteger(puntos) || puntos < 0 || puntos > 1000) {
        return { error: `Revisa los niveles de «${nombre}»: cada uno necesita nombre y un puntaje entero de 0 a 1000.` };
      }
      if (etiquetas.has(nivel.label.trim().toLowerCase())) return { error: `«${nombre}» tiene niveles con el mismo nombre.` };
      etiquetas.add(nivel.label.trim().toLowerCase());
      nivelesLimpios.push({ label: nivel.label.trim(), points: puntos, descriptor: texto(nivel.descriptor, 1, 400) ? nivel.descriptor.trim() : '' });
    }
    nivelesLimpios.sort((a, b) => b.points - a.points);
    if (new Set(nivelesLimpios.map((nivel) => nivel.points)).size !== nivelesLimpios.length) {
      return { error: `Los niveles de «${nombre}» deben tener puntajes distintos.` };
    }
    limpios.push({ name: nombre, description: texto(criterio.description, 1, 400) ? criterio.description.trim() : '', levels: nivelesLimpios });
  }
  return { criterios: limpios };
}

export const puntajeMaximo = (criterios) => criterios.reduce((suma, criterio) => suma + criterio.levels[0].points, 0);

// Ajusta los puntajes para que la suma de los máximos sea exactamente el puntaje de la tarea.
// Se usa con lo que propone la IA; al docente se le pide que cuadre la suma él mismo.
export function escalarRubrica(criterios, maximo) {
  const actual = puntajeMaximo(criterios);
  if (!actual || actual === maximo) return criterios;
  const factor = maximo / actual;
  const escalados = criterios.map((criterio) => ({ ...criterio, levels: criterio.levels.map((nivel) => ({ ...nivel, points: Math.round(nivel.points * factor) })) }));
  // El redondeo puede dejar una diferencia pequeña: se corrige en el máximo del primer criterio.
  const diferencia = maximo - puntajeMaximo(escalados);
  escalados[0].levels[0].points += diferencia;
  // Si el redondeo dejó dos niveles con el mismo puntaje, la rúbrica no se usa.
  return escalados.every((criterio) => new Set(criterio.levels.map((nivel) => nivel.points)).size === criterio.levels.length
    && criterio.levels.every((nivel, indice) => indice === 0 || nivel.points < criterio.levels[indice - 1].points)
    && criterio.levels.every((nivel) => nivel.points >= 0)) ? escalados : null;
}
