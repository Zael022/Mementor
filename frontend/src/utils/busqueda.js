// Búsqueda del curso (Parte D): misma normalización que el servidor (sin tildes ni mayúsculas)
// y partes del texto para resaltar sin usar HTML (React escapa todo el texto).
export function normalizarConMapa(texto = '') {
  let norm = '';
  const mapa = [];
  for (let i = 0; i < texto.length; i += 1) {
    const plano = texto[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (const letra of plano) { norm += letra; mapa.push(i); }
  }
  return { norm, mapa };
}

export function terminosDe(q = '') {
  return [...new Set(normalizarConMapa(q).norm.split(/\s+/).filter(Boolean))].slice(0, 8);
}

// Divide el texto en partes marcadas o no según dónde aparecen los términos.
export function partesResaltadas(texto = '', terminos = []) {
  if (!texto || !terminos.length) return [{ texto, marca: false }];
  const { norm, mapa } = normalizarConMapa(texto);
  const marcas = new Array(texto.length).fill(false);
  for (const termino of terminos) {
    let desde = norm.indexOf(termino);
    while (termino && desde >= 0) {
      const inicio = mapa[desde];
      const fin = mapa[desde + termino.length - 1];
      for (let i = inicio; i <= fin; i += 1) marcas[i] = true;
      desde = norm.indexOf(termino, desde + termino.length);
    }
  }
  const partes = [];
  for (let i = 0; i < texto.length; i += 1) {
    const ultima = partes[partes.length - 1];
    if (ultima && ultima.marca === marcas[i]) ultima.texto += texto[i];
    else partes.push({ texto: texto[i], marca: marcas[i] });
  }
  return partes;
}

// Tipos de contenido, en el orden en que se agrupan los resultados.
export const TIPOS_CONTENIDO = [
  { id: 'announcement', texto: 'Anuncios', uno: 'Anuncio' },
  { id: 'lesson', texto: 'Lecciones', uno: 'Lección' },
  { id: 'material', texto: 'Materiales', uno: 'Material' },
  { id: 'document', texto: 'Dentro de documentos', uno: 'Documento' },
  { id: 'assignment', texto: 'Tareas', uno: 'Tarea' },
  { id: 'assessment', texto: 'Evaluaciones', uno: 'Evaluación' },
  { id: 'quiz', texto: 'Quizzes', uno: 'Quiz' },
  { id: 'session', texto: 'Clases en vivo', uno: 'Clase en vivo' },
  { id: 'recording', texto: 'Grabaciones', uno: 'Grabación' },
];
export const NOMBRE_TIPO = Object.fromEntries(TIPOS_CONTENIDO.map((tipo) => [tipo.id, tipo.uno]));

// Fecha local AAAA-MM-DD (para los filtros de fecha).
export function diaLocal(fecha = new Date()) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

export function sumarDias(dia, cantidad) {
  const [anio, mes, fecha] = dia.split('-').map(Number);
  return diaLocal(new Date(anio, mes - 1, fecha + cantidad));
}
