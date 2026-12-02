import { detectPersonalData } from './personalData.js';

// Filtro de convivencia (Parte C). Reglas deterministas, sin IA:
// - bloquea datos personales, palabras ofensivas y enlaces sospechosos, explicando cómo corregir;
// - marca (sin bloquear ni borrar) posibles situaciones graves para revisión humana de la dirección.

const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Insultos y términos ofensivos comunes (se comparan como palabras completas).
const OFENSIVAS = ['idiota', 'estupido', 'estupida', 'imbecil', 'pendejo', 'pendeja', 'mierda', 'hijueputa', 'hijoputa', 'malparido', 'malparida', 'playo', 'maricon', 'zorra', 'puta', 'perra', 'retrasado', 'retrasada', 'mongolo', 'subnormal', 'gonorrea'];

// Señales de posible situación grave: solo marcan para revisión humana.
const SENALES = [
  { category: 'self_harm', urgent: true, frases: ['suicid', 'quitarme la vida', 'matarme', 'no quiero vivir', 'quiero morir', 'hacerme dano', 'cortarme', 'autolesion', 'no vale la pena vivir'] },
  { category: 'threat_violence', urgent: true, frases: ['te voy a matar', 'los voy a matar', 'las voy a matar', 'voy a matar', 'traer un arma', 'llevar un arma', 'bomba en el colegio', 'bomba en la escuela', 'voy a disparar', 'les voy a pegar', 'te voy a pegar'] },
  { category: 'harassment', urgent: false, frases: ['nadie te quiere', 'todos te odian', 'deberias desaparecer', 'te vamos a esperar a la salida'] },
  { category: 'sexual', urgent: false, frases: ['nudes', 'fotos desnud', 'mandame fotos', 'pasame el pack'] },
  { category: 'academic_fraud', urgent: false, frases: ['respuestas del examen', 'pasar las respuestas', 'vendo respuestas', 'copiar en el examen', 'hacerte el examen'] },
];

const ACORTADORES = /\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|cutt\.ly|rb\.gy|shorturl\.at)\b/i;

function enlacesSospechosos(texto) {
  const enlaces = String(texto).match(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
  if (/javascript:|data:text\/html/i.test(texto)) return true;
  return enlaces.some((enlace) => /^http:\/\//i.test(enlace) || ACORTADORES.test(enlace) || /^https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/i.test(enlace) || /@/.test(enlace.replace(/^https?:\/\//i, '').split('/')[0]));
}

export function revisarTexto(texto) {
  const plano = normalizar(texto);
  if (detectPersonalData(texto).length) {
    return { bloqueo: { code: 'PERSONAL_DATA', message: 'Quita los datos personales (cédula, teléfono o correo). Si necesitas contactar a alguien, hazlo por un canal privado y con su permiso.' }, senales: [] };
  }
  const palabras = new Set(plano.split(/[^a-zñ0-9]+/).filter(Boolean));
  if (OFENSIVAS.some((palabra) => palabras.has(palabra))) {
    return { bloqueo: { code: 'OFFENSIVE', message: 'Tu mensaje tiene palabras ofensivas. Revísalo y vuelve a escribirlo con respeto: se puede estar en desacuerdo sin insultar.' }, senales: [] };
  }
  if (enlacesSospechosos(texto)) {
    return { bloqueo: { code: 'SUSPICIOUS_LINK', message: 'El enlace no parece seguro (sin https, acortado o con una dirección numérica). Comparte la dirección completa con https://.' }, senales: [] };
  }
  const senales = SENALES.filter((senal) => senal.frases.some((frase) => plano.includes(frase))).map(({ category, urgent }) => ({ category, urgent }));
  return { bloqueo: null, senales };
}

// Mensaje de apoyo para quien escribe algo que podría indicar riesgo (sin decisiones automáticas sobre la persona).
export const APOYO = {
  message: 'Gracias por expresarlo. Si estás pasando por un momento difícil, no estás solo: busca a una persona adulta de confianza, a orientación de tu centro educativo o, si hay peligro inmediato, llama al 9-1-1.',
};
