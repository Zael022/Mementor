import { normalize, terms } from './textChunks.js';

// Verificación determinista de afirmaciones del tutor contra los pasajes que cita.
// Una cita válida no basta: cada oración con contenido debe estar respaldada por el pasaje.
// No es una prueba de verdad. Detecta:
// - números que no están en la fuente;
// - números que la fuente asocia a otra cosa (por ejemplo, nota y asistencia intercambiadas);
// - afirmaciones que niegan lo que la fuente afirma, o al revés;
// - oraciones sin relación con el pasaje.

const NUMBER_WORDS = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, quinientos: 500, mil: 1000,
  medio: 0.5, media: 0.5, mitad: 0.5, doble: 2, triple: 3,
};
// «un», «una» y «uno» casi siempre son artículos: solo cuentan como número si van con cifras o unidades.
const ARTICLES = new Set(['un', 'una', 'uno']);
// Mínimo de términos propios de la oración que deben aparecer en el pasaje citado.
export const MIN_COVERAGE = 0.34;

// Números de un texto: cifras (3, 4,5, 1.000) y números escritos con letras.
// «por ciento» indica porcentaje, no el número cien.
const percent = (text) => text.replace(/\bpor\s+ciento\b/g, ' porciento ');

export function numbersIn(text) {
  const plain = percent(normalize(text));
  const found = new Set();
  for (const match of plain.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const raw = match[0];
    // 1.000 o 1,000 de miles; 4,5 o 4.5 decimal.
    const thousands = /^\d{1,3}([.,]\d{3})+$/.test(raw);
    const value = thousands ? Number(raw.replace(/[.,]/g, '')) : Number(raw.replace(',', '.'));
    if (Number.isFinite(value)) found.add(value);
  }
  for (const word of plain.match(/[a-z]+/g) || []) {
    if (word in NUMBER_WORDS && !ARTICLES.has(word)) found.add(NUMBER_WORDS[word]);
  }
  return found;
}

// Divide una respuesta en oraciones conservando las marcas [S1] de cada una.
export function splitClaims(answer) {
  return String(answer || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .split(/(?<=[.!?;:])\s+|\n+/)
    // Quita viñetas y numeración de listas («1.», «2)»), pero no la cifra con que empieza una cuenta («2/7 + 3/7»).
    .map((sentence) => sentence.replace(/^(?:[\s>*#-]+|\d+[.)](?=\s|$))+/, '').trim())
    .filter(Boolean);
}

const markersOf = (sentence) => [...sentence.matchAll(/\[(S\d{1,2})\]/g)].map((match) => match[1]);

// Una oración necesita respaldo si afirma algo: tiene números o al menos tres términos de contenido.
function needsSupport(sentence) {
  return numbersIn(sentence.replace(/\[S\d{1,2}\]/g, '')).size > 0 || terms(sentence.replace(/\[S\d{1,2}\]/g, '')).length >= 3;
}

// Palabras que invierten el sentido de lo que viene después. «sin» queda fuera: suele ser parte del tema («sin costo»).
const NEGATIONS = new Set(['no', 'ni', 'nunca', 'jamas', 'tampoco', 'ningun', 'ninguna', 'ninguno', 'nadie', 'nada']);
// Términos que se miran a cada lado de un número para saber a qué se refiere.
const NUMBER_CONTEXT = 3;
// Términos que alcanza una negación y distancia a la que una negación afecta a un término.
const NEGATION_SCOPE = 3;
const NEGATION_REACH = 4;
// En el otro texto, lo que acompaña a lo negado tiene que ir a 2 términos como mucho: «se suman los
// numeradores y se conserva el denominador» no es «se suman los denominadores».
const NEGATION_NEXT = 2;
// Diferencia mínima para decir que un número está asociado a otra cosa: evita rechazar paráfrasis dudosas.
const CONTEXT_MARGIN = 2;

function numberValue(token) {
  if (/^\d/.test(token)) {
    const thousands = /^\d{1,3}([.,]\d{3})+$/.test(token);
    const value = thousands ? Number(token.replace(/[.,]/g, '')) : Number(token.replace(',', '.'));
    return Number.isFinite(value) ? value : null;
  }
  return token in NUMBER_WORDS && !ARTICLES.has(token) ? NUMBER_WORDS[token] : null;
}

// Convierte un texto en una secuencia de piezas: número, negación o término de contenido, por oración.
function tokenize(text) {
  return percent(normalize(text))
    .replace(/\[s\d{1,2}\]/g, ' ')
    .split(/[.!?;:\n]+/)
    .map((sentence) => (sentence.match(/\d+(?:[.,]\d+)*|[a-z0-9]+/g) || []).flatMap((word) => {
      if (NEGATIONS.has(word)) return [{ kind: 'neg' }];
      const value = numberValue(word);
      if (value !== null) return [{ kind: 'num', value }];
      const [term] = terms(word);
      return term ? [{ kind: 'term', term }] : [];
    }))
    .filter((tokens) => tokens.length);
}

// Para cada número, los términos más cercanos antes y después dentro de su oración, sin pasar de otro número.
function numberContexts(sentences) {
  const contexts = [];
  for (const tokens of sentences) {
    tokens.forEach((token, index) => {
      if (token.kind !== 'num') return;
      const near = new Set();
      for (const step of [-1, 1]) {
        let taken = 0;
        for (let at = index + step; at >= 0 && at < tokens.length && taken < NUMBER_CONTEXT; at += step) {
          if (tokens[at].kind === 'num') break;
          if (tokens[at].kind === 'term') { near.add(tokens[at].term); taken += 1; }
        }
      }
      contexts.push({ value: token.value, near });
    });
  }
  return contexts;
}

const overlap = (a, b) => [...a].filter((term) => b.has(term)).length;

// Expresiones con varios números unidos por operaciones («1/2 = 2/4», «2/5 × 4/3 = 8/15»).
const EXPRESSION = /\d+(?:[.,]\d+)*(?:\s*[/×x÷*+=\-–]\s*\d+(?:[.,]\d+)*)+/g;
const expressionsOf = (text) => [...normalize(text).matchAll(EXPRESSION)].map((match) => match[0]);
// Números que forman parte de una cuenta: su sentido lo da la operación, no las palabras de alrededor.
function expressionNumbers(claim) {
  const found = new Set();
  expressionsOf(claim).forEach((expression) => numbersIn(expression).forEach((value) => found.add(value)));
  return found;
}

// Valor de un lado de una cuenta: la barra de fracción primero («2/5 ÷ 3/4» son dos fracciones), luego × ÷ y al final + −.
function evaluateSide(side) {
  const raw = side.match(/\d+(?:[.,]\d+)*|[/×x÷*+\-–]/g) || [];
  const parts = [];
  for (let index = 0; index < raw.length; index += 1) {
    if (/^\d/.test(raw[index]) && raw[index + 1] === '/' && /^\d/.test(raw[index + 2] ?? '')) {
      const top = numberValue(raw[index]);
      const bottom = numberValue(raw[index + 2]);
      if (top === null || bottom === null || bottom === 0) return null;
      parts.push(top / bottom);
      index += 2;
    } else parts.push(/^\d/.test(raw[index]) ? numberValue(raw[index]) : raw[index]);
  }
  const terms = [];
  let product = null;
  let pending = '*';
  let sign = 1;
  for (const part of parts) {
    if (part === null) return null;
    if (typeof part === 'number') {
      const value = part;
      product = product === null ? value : (pending === '*' ? product * value : product / value);
    } else if ('+-–'.includes(part)) {
      if (product === null) return null;
      terms.push(sign * product);
      sign = part === '+' ? 1 : -1;
      product = null;
      pending = '*';
    } else {
      pending = '/÷'.includes(part) ? '/' : '*';
    }
  }
  if (product === null) return null;
  terms.push(sign * product);
  return terms.reduce((sum, value) => sum + value, 0);
}

// Cuentas con «=» cuyos lados no dan lo mismo («1/2 + 1/4 = 2/6»). Con decimales se acepta el redondeo.
export function wrongArithmetic(text) {
  return expressionsOf(text).filter((expression) => expression.includes('=')).filter((expression) => {
    const values = expression.split('=').map(evaluateSide);
    if (values.some((value) => value === null || !Number.isFinite(value))) return false;
    const tolerance = /\d[.,]\d/.test(expression) ? 0.01 : 1e-9;
    return values.some((value) => Math.abs(value - values[0]) > tolerance * Math.max(1, Math.abs(values[0])));
  });
}

// Un número de la oración está mal asociado si su contexto se parece claramente más al de otro número de la fuente.
function misplacedNumbers(claimSentences, supportSentences) {
  const bySource = new Map();
  for (const { value, near } of numberContexts(supportSentences)) {
    const known = bySource.get(value) || new Set();
    near.forEach((term) => known.add(term));
    bySource.set(value, known);
  }
  if (bySource.size < 2) return [];
  const misplaced = [];
  for (const { value, near } of numberContexts(claimSentences)) {
    const own = overlap(near, bySource.get(value) || new Set());
    const best = Math.max(...[...bySource].filter(([other]) => other !== value).map(([, context]) => overlap(near, context)));
    if (best >= own + CONTEXT_MARGIN) misplaced.push(value);
  }
  return misplaced;
}

// Lo que alcanza una negación (términos y números) y lo que aparece sin ninguna negación cerca.
// Los números cuentan como «#valor» para que «nunca puede ser cero» se compare con «puede ser cero».
const itemOf = (token) => (token.kind === 'term' ? token.term : token.kind === 'num' ? `#${token.value}` : null);
function polarity(sentences) {
  const negated = [];
  const affirmed = new Set();
  const seenNegated = new Set();
  // Posición de cada término afirmado dentro de su oración, para saber si dos de ellos van juntos.
  const placed = [];
  for (const tokens of sentences) {
    const positions = new Map();
    placed.push(positions);
    tokens.forEach((token, index) => {
      if (token.kind === 'neg') {
        const scope = [];
        for (let at = index + 1; at < tokens.length && scope.length < NEGATION_SCOPE; at += 1) {
          const item = itemOf(tokens[at]);
          if (item) scope.push(item);
        }
        // El sujeto: el término o número más cercano antes de la negación («el denominador nunca…», «el cero no…»).
        const subject = itemOf(tokens.slice(Math.max(0, index - NEGATION_REACH), index).reverse().find((item) => item.kind !== 'neg') ?? {});
        if (scope.length) negated.push({ scope, subject });
      }
      const item = itemOf(token);
      if (!item) return;
      const before = tokens.slice(Math.max(0, index - NEGATION_REACH), index);
      if (before.some((previous) => previous.kind === 'neg')) seenNegated.add(item);
      else {
        affirmed.add(item);
        positions.set(item, [...(positions.get(item) ?? []), index]);
      }
    });
  }
  // Un término que alguna vez aparece negado no cuenta como afirmado: ante la duda, no se rechaza.
  seenNegated.forEach((item) => affirmed.delete(item));
  return { negated, affirmed, placed };
}

// Indica si «item» está afirmado junto a «anchor» en una misma oración y en el orden de la negación:
// lo negado va justo después («se suman los denominadores») y el sujeto, justo antes («el denominador puede…»).
// Así «…con ese denominador y luego se suman los numeradores» no se lee como «se suman los denominadores».
function affirmedNear(placed, anchor, item, { before = false } = {}) {
  return placed.some((positions) => (positions.get(anchor) ?? []).some((at) => (positions.get(item) ?? [])
    .some((other) => (before ? other < at && at - other <= NEGATION_REACH : other > at && other - at <= NEGATION_NEXT))));
}

// Una negación contradice al otro texto si lo que niega aparece allí afirmado. Lo primero que se niega
// (casi siempre el verbo o el valor) tiene que estar afirmado, y además otra parte de lo negado o el sujeto.
// Así «no se puede dividir un entero» no choca con «las fracciones son partes de un entero».
// En un consejo de estudio (strict) tiene que coincidir todo lo negado o el sujeto: «dividir el entero en más
// partes» no choca con «no se puede dividir un entero en cero partes».
// Las otras partes cuentan solo si están afirmadas en la misma oración y cerca de lo primero que se niega.
function contradicts(from, to, { strict = false } = {}) {
  const { affirmed, placed } = polarity(to);
  return polarity(from).negated.some(({ scope, subject }) => {
    if (!affirmed.has(scope[0])) return false;
    const together = (item) => item === scope[0] || (affirmed.has(item) && affirmedNear(placed, scope[0], item));
    const withSubject = subject !== null && subject !== scope[0] && affirmed.has(subject) && affirmedNear(placed, scope[0], subject, { before: true });
    // Si se niega una sola cosa y hay sujeto, el sujeto decide: «el cero no tiene inversa» no choca con
    // «la inversa de 3/4 es 4/3», pero sí con «el cero tiene inversa».
    if (scope.length === 1 && subject !== null && subject !== scope[0]) return withSubject;
    const found = scope.filter(together).length;
    const enough = strict ? found === scope.length : found >= Math.min(2, scope.length);
    return enough || withSubject;
  });
}

// Consejos de estudio: oraciones que piden a la persona razonar («Fíjate en…», «Compara…») o le hacen
// una pregunta. No afirman un dato, así que no se exige que sus palabras estén en la fuente; sí se revisa
// que no traigan números ajenos ni contradigan el pasaje. «Fíjate que…» afirma algo y se revisa completa.
// «que» sin tilde introduce una afirmación («fíjate que…»); «qué» con tilde, una pregunta («revisa qué significa…»).
const COACHING = /^(f[ií]jate|compara|piensa|preg[uú]ntate|intenta|practica|observa|revisa|analiza|imagina|considera|busca|identifica|relee|repasa|vuelve a|puedes (razonar|comparar|pensar|revisar|fijarte|preguntarte|repasar|observar|analizar))(?![\wáéíóúñ])(?!\s+(en\s+)?que(?![\wáéíóúñ]))/;
// Frases en las que el tutor habla de sí mismo o de la evaluación, sin dar un dato del curso.
const META = /\b(no (te )?puedo (dar|decir|indicar)|te doy una pista|si quieres,? (te )?puedo|puedo (proponerte|darte|explicarte|mostrarte|ayudarte)|(las fuentes|el material|la lecci[oó]n|la gu[ií]a) (del curso )?no (explica|detalla|cubre|incluye|menciona|dice)n?(?![a-z])|evaluaci[oó]n (que est[aá] )?abierta|consult(a|ar|es) (a tu|al|con tu|con el) docente|intentaba darme|lo trat[eé]|no lo segu[ií])/;
export function isCoaching(sentence) {
  const plain = sentence.replace(/\[S\d{1,2}\]/g, '').trim();
  // También se quita una etiqueta corta de pista o práctica («**Pista para practicar:** intenta…»).
  const lower = plain.toLowerCase().replace(/^\**\s*(pista|pr[aá]ctica|para practicar|reto|ejercicio)[\wáéíóúñ ]{0,20}:\**\s*/, '')
    .replace(/^(y|adem[aá]s|luego|despu[eé]s|ahora|tambi[eé]n|como pista),?\s+/, '');
  return COACHING.test(lower) || META.test(lower) || /^¿[^?]*\?$/.test(plain);
}

// Revisa una oración contra el texto que la respalda.
export function checkClaim(sentence, supportText, { coaching = false } = {}) {
  const clean = sentence.replace(/\[S\d{1,2}\]/g, '');
  const supportNumbers = numbersIn(supportText);
  const missingNumbers = [...numbersIn(clean)].filter((value) => !supportNumbers.has(value));
  if (missingNumbers.length) return { ok: false, reason: 'number_not_in_source', missingNumbers };
  const claimTokens = tokenize(clean);
  const supportTokens = tokenize(supportText);
  const wrong = wrongArithmetic(clean);
  if (wrong.length) return { ok: false, reason: 'wrong_arithmetic', expressions: wrong };
  const inExpressions = expressionNumbers(clean);
  const misplaced = coaching ? [] : misplacedNumbers(claimTokens, supportTokens).filter((value) => !inExpressions.has(value));
  if (misplaced.length) return { ok: false, reason: 'number_context_mismatch', misplacedNumbers: misplaced };
  const claimTerms = [...new Set(terms(clean))];
  // Se compara contra la oración del pasaje que más se parece, para no mezclar el sentido de oraciones distintas.
  // Va antes del mínimo de términos: «el denominador puede ser cero» es corta y contradice a la fuente.
  const claimSet = new Set(claimTerms);
  const closest = supportTokens
    .map((tokens) => ({ tokens, shared: overlap(new Set(tokens.filter((t) => t.kind === 'term').map((t) => t.term)), claimSet) }))
    .sort((a, b) => b.shared - a.shared);
  const top = closest.filter((item) => item.shared > 0 && item.shared >= closest[0].shared - 1).map((item) => item.tokens);
  // Una pregunta («¿puede el denominador ser cero?») no afirma nada: no se revisa su sentido.
  const isQuestion = /[¿?]/.test(clean);
  const negationMismatch = !isQuestion && top.length > 0 && (contradicts(claimTokens, top) || contradicts(top, claimTokens, { strict: coaching }));
  if (coaching) return negationMismatch ? { ok: false, reason: 'negation_mismatch' } : { ok: true, coaching: true };
  if (claimTerms.length < 3) return negationMismatch ? { ok: false, reason: 'negation_mismatch' } : { ok: true };
  const supportTerms = new Set(terms(supportText));
  const covered = claimTerms.filter((term) => supportTerms.has(term) || [...supportTerms].some((other) => other.length > 4 && term.length > 4 && (other.startsWith(term.slice(0, 5)) || term.startsWith(other.slice(0, 5)))));
  const coverage = covered.length / claimTerms.length;
  if (coverage < MIN_COVERAGE) return { ok: false, reason: 'low_overlap', coverage };
  if (negationMismatch) return { ok: false, reason: 'negation_mismatch', coverage };
  return { ok: true, coverage };
}

function labelCheck(sentence, supportText) {
  const supportNumbers = numbersIn(supportText);
  const missingNumbers = [...numbersIn(sentence.replace(/\[S\d{1,2}\]/g, ''))].filter((value) => !supportNumbers.has(value));
  return missingNumbers.length ? { ok: false, reason: 'number_not_in_source', missingNumbers } : { ok: true, coaching: true };
}

// Verifica toda la respuesta. Las oraciones con marca se comparan con sus fuentes;
// las que no tienen marca, con el conjunto de fuentes citadas.
export function verifyAnswer(answer, citedSources) {
  if (!citedSources.length) return { ok: false, failures: [{ sentence: null, reason: 'no_sources' }] };
  const byId = new Map(citedSources.map((source) => [source.sourceId, source.text || '']));
  const allText = citedSources.map((source) => source.text || '').join('\n');
  const failures = [];
  let checked = 0;
  let coached = 0;
  for (const sentence of splitClaims(answer)) {
    if (!needsSupport(sentence)) continue;
    const ids = markersOf(sentence).filter((id) => byId.has(id));
    const support = ids.length ? ids.map((id) => byId.get(id)).join('\n') : allText;
    // Una etiqueta («**Numerador**:», «Vamos por pasos:») presenta lo que sigue: solo se revisan sus números.
    const label = /:\**\s*$/.test(sentence.replace(/\[S\d{1,2}\]/g, '').trim());
    const result = label ? labelCheck(sentence, support) : checkClaim(sentence, support, { coaching: isCoaching(sentence) });
    if (result.coaching) coached += 1; else checked += 1;
    if (!result.ok) failures.push({ sentence, ...result });
  }
  // Una respuesta hecha solo de consejos no muestra respaldo: necesita al menos un dato verificado.
  if (coached && !checked) failures.push({ sentence: null, reason: 'only_coaching' });
  // Una respuesta sin afirmaciones verificables (por ejemplo, una pregunta de vuelta) no tiene nada que contradecir.
  return { ok: failures.length === 0, checked, coached, failures };
}
