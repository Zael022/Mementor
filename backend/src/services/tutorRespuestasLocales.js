import { Op } from 'sequelize';
import { Course, Lesson } from '../models/index.js';
import { redactPersonalData } from '../utils/personalData.js';
import { normalize, terms } from '../utils/textChunks.js';

// Respuestas del tutor que no usan el modelo: saludos, «¿qué curso es este?» y preguntas sin respaldo en el material.
// Se arman solo con datos reales del curso (título, descripción y lecciones publicadas), así que nunca inventan contenido.
// Varían según el turno y lo que se preguntó para que el tutor no repita siempre la misma frase.

const MAX_TEMAS = 4;
const MAX_DESCRIPCION = 220;

// «¿Qué materia/curso estamos viendo?», «¿de qué trata el curso?», «¿qué temas hay?».
const SOBRE_EL_CURSO = /\b(qu[eé]\s+(materia|curso|clase|asignatura|tema[s]?)\s+(estamos|es\s+(este|esta)|hay|tiene|vemos|llevamos|veremos|toca))|(de\s+qu[eé]\s+(trata|se\s+trata|va)\b)|(qu[eé]\s+(puedo|me\s+puedes)\s+preguntar)|(qu[eé]\s+(temas|lecciones)\b)/i;
const SALUDO = /^\s*(hola+|buen[oa]s(\s+(d[ií]as|tardes|noches))?|hey|qu[eé]\s+tal|saludos)\b[\s!¡.,?¿]*$/i;
const GRACIAS = /^\s*(muchas\s+)?(gracias|grax|te\s+agradezco|perfecto,?\s+gracias|ok,?\s+gracias)\b[\s!¡.,]*$/i;

// Elige una variante según el turno: dos avisos seguidos nunca usan la misma frase.
const variante = (lista, turno) => lista[Math.abs(turno) % lista.length];

// Palabras clave tal como las escribió la persona (sin signos ni palabras vacías), para nombrar lo que buscó.
export function temaPreguntado(pregunta) {
  const palabras = redactPersonalData(String(pregunta || ''))
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((palabra) => palabra.length > 1 && terms(palabra).length > 0)
    .filter((palabra) => !/^(qu[eé]|c[oó]mo|cu[aá]l(es)?|explica(me)?|dime|puedes|sirve|significa|hago|calculo|hacer|calcular)$/i.test(palabra));
  return palabras.slice(0, 4).join(' ').toLowerCase();
}

// Quita marcas de Markdown del texto que escriben docentes o estudiantes antes de meterlo en la respuesta.
const plano = (texto) => String(texto || '').replace(/[*_`[\]#>|]/g, '').replace(/\s+/g, ' ').trim();

// Lecciones publicadas del curso; primero las que comparten alguna palabra con la pregunta.
export function ordenarTemas(lecciones, pregunta) {
  const buscadas = new Set(terms(pregunta));
  const puntaje = (titulo) => terms(titulo).filter((palabra) => buscadas.has(palabra)).length;
  return [...lecciones]
    .map((titulo, indice) => ({ titulo: plano(titulo), indice, puntos: puntaje(titulo) }))
    .filter((tema) => tema.titulo)
    .sort((a, b) => b.puntos - a.puntos || a.indice - b.indice)
    .map((tema) => tema.titulo)
    .filter((titulo, indice, lista) => lista.indexOf(titulo) === indice)
    .slice(0, MAX_TEMAS);
}

// Datos del curso para armar la respuesta: solo lo que la persona ya puede ver en él.
export async function contextoDelCurso(courseId) {
  const curso = await Course.findByPk(courseId, { attributes: ['id', 'title', 'description'] });
  const lecciones = await Lesson.findAll({
    where: { courseId, status: 'published', publishedAt: { [Op.ne]: null } },
    attributes: ['title'], order: [['position', 'ASC'], ['id', 'ASC']], limit: 40,
  });
  return { titulo: plano(curso?.title) || 'este curso', descripcion: plano(curso?.description), lecciones: lecciones.map((leccion) => leccion.title) };
}

// Decide si la pregunta se responde sin buscar en el material: saludo, agradecimiento o «¿de qué es el curso?».
export function tipoDeRespuestaLocal(pregunta) {
  const texto = String(pregunta || '');
  if (SALUDO.test(texto)) return 'GREETING';
  if (GRACIAS.test(texto)) return 'THANKS';
  if (SOBRE_EL_CURSO.test(texto)) return 'COURSE_OVERVIEW';
  return null;
}

const listaTemas = (temas) => temas.map((tema) => `- ${tema}`).join('\n');
const sinLecciones = (curso) => `Todavía no hay lecciones publicadas en **${curso.titulo}**, así que aún no tengo material para responder. Cuando tu docente publique la primera, pregúntame de nuevo.`;

// Arma el texto de una respuesta local. «turno» cuenta los avisos previos del hilo; «repetida» indica que preguntó lo mismo otra vez.
export function armarRespuestaLocal(codigo, { curso, pregunta = '', turno = 0, repetida = false }) {
  const temas = ordenarTemas(curso.lecciones, pregunta);
  if (codigo === 'GREETING') {
    const saludo = variante(['¡Hola!', '¡Hola! Qué bueno verte por aquí.', '¡Hola de nuevo!'], turno);
    if (!temas.length) return { texto: `${saludo} ${sinLecciones(curso)}`, sugerencias: [] };
    return {
      texto: `${saludo} Soy el tutor de **${curso.titulo}**. Respondo con el material publicado del curso y te muestro de dónde sale cada respuesta.\n\nPuedes empezar por:\n${listaTemas(temas)}`,
      sugerencias: temas,
    };
  }
  if (codigo === 'THANKS') {
    const texto = variante([
      '¡Con gusto! Si te surge otra duda del curso, aquí estoy.',
      '¡De nada! Cuando quieras repasamos otro tema.',
      '¡Para eso estoy! Pregúntame lo que necesites del material.',
    ], turno);
    return { texto, sugerencias: [] };
  }
  if (codigo === 'COURSE_OVERVIEW') {
    if (!temas.length) return { texto: `Estás en **${curso.titulo}**. ${sinLecciones(curso)}`, sugerencias: [] };
    const descripcion = curso.descripcion ? ` ${curso.descripcion.slice(0, MAX_DESCRIPCION)}${curso.descripcion.length > MAX_DESCRIPCION ? '…' : ''}` : '';
    const total = curso.lecciones.length;
    const cuantas = total > temas.length ? `Tiene ${total} lecciones publicadas; algunas son:` : `Sus lecciones publicadas son:`;
    return { texto: `Estás en **${curso.titulo}**.${descripcion}\n\n${cuantas}\n${listaTemas(temas)}\n\nPregúntame sobre cualquiera de ellas.`, sugerencias: temas };
  }

  // Sin respaldo en el material: dice qué buscó, ofrece lo que sí hay y nunca responde con conocimiento propio.
  const tema = plano(temaPreguntado(pregunta));
  if (!curso.lecciones.length) return { texto: sinLecciones(curso), sugerencias: [] };
  let apertura;
  if (repetida) {
    apertura = tema
      ? `Sigo sin encontrar «${tema}» en el material, aunque lo preguntes otra vez. Puede que se vea más adelante o en otro curso; tu docente te puede orientar.`
      : 'Sigo sin encontrar eso en el material del curso. Tu docente te puede orientar.';
  } else if (tema) {
    apertura = variante([
      `No encontré «${tema}» en el material de **${curso.titulo}**.`,
      `Busqué «${tema}» en las lecciones publicadas y no aparece.`,
      `«${tema}» todavía no está en el material de este curso.`,
      `Por ahora no tengo material del curso sobre «${tema}».`,
    ], turno);
  } else {
    apertura = variante([
      'No logré entender qué tema buscas.',
      'No me quedó claro sobre qué tema es la pregunta.',
    ], turno);
  }
  const cierre = variante([
    'Elige uno o pregúntame con otras palabras.',
    'Si tu duda es de otro curso, ábrelo y pregúntame ahí.',
    'Prueba a nombrar el tema como aparece en la lección.',
  ], turno);
  return { texto: `${apertura}\n\nLo que sí puedo explicarte de este curso:\n${listaTemas(temas)}\n\n${cierre}`, sugerencias: temas };
}

// Dos preguntas son «la misma» si tienen las mismas palabras clave.
export function esMismaPregunta(a, b) {
  const clave = (texto) => [...new Set(terms(texto))].sort().join(' ');
  return Boolean(a && b) && clave(a) !== '' && clave(a) === clave(b) && normalize(a).length > 0;
}
