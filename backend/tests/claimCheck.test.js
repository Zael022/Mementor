import test from 'node:test';
import assert from 'node:assert/strict';
import { checkClaim, numbersIn, verifyAnswer, wrongArithmetic } from '../src/utils/claimCheck.js';
import { parseModelReply, parseStreamReply } from '../src/services/tutorService.js';

// M05: una cita auténtica no convierte en respaldada una afirmación que contradice su pasaje.
const S1 = { sourceId: 'S1', text: 'Dos más dos son cuatro.' };
const fraccion = { sourceId: 'S1', text: 'Una fracción representa partes iguales de una unidad. El denominador indica en cuántas partes se divide la unidad y nunca es cero.' };

test('reconoce números en cifras y en palabras', () => {
  assert.deepEqual([...numbersIn('Dos más dos son cuatro')].sort(), [2, 4]);
  assert.deepEqual([...numbersIn('El plazo es de 3 días; 1.000 colones o 4,5 puntos')].sort((a, b) => a - b), [3, 4.5, 1000]);
  // «un» y «una» funcionan como artículos.
  assert.equal(numbersIn('Una fracción tiene un numerador').size, 0);
});

test('rechaza «Dos más dos son nueve» aunque cite la fuente real', () => {
  assert.equal(checkClaim('Dos más dos son nueve [S1].', S1.text).ok, false);
  assert.equal(checkClaim('Dos más dos son cuatro [S1].', S1.text).ok, true);
  assert.equal(parseStreamReply('Dos más dos son nueve [S1].', [S1]).grounded, false);
  assert.equal(parseModelReply(JSON.stringify({ answer: 'Dos más dos son nueve.', citedSourceIds: ['S1'], grounded: true }), [S1]).grounded, false);
  assert.equal(parseStreamReply('Dos más dos son cuatro [S1].', [S1]).grounded, true);
});

test('rechaza una oración sin relación con el pasaje que cita', () => {
  const result = verifyAnswer('La fotosíntesis convierte luz solar en energía química dentro del cloroplasto [S1].', [fraccion]);
  assert.equal(result.ok, false);
  assert.equal(result.failures[0].reason, 'low_overlap');
});

test('acepta una explicación con sus propias palabras que conserva los términos de la fuente', () => {
  const answer = 'Una fracción muestra partes iguales de una unidad [S1]. El denominador dice en cuántas partes se divide la unidad [S1] y no puede ser cero [S1].';
  assert.equal(verifyAnswer(answer, [fraccion]).ok, true);
});

test('una fuente citada sin afirmaciones que verificar no se considera contradicha', () => {
  assert.equal(verifyAnswer('¿Quieres un ejemplo?', [fraccion]).ok, true);
  assert.equal(verifyAnswer('Algo', []).ok, false);
});

// Auditoría de producción H-01: una cita auténtica con cifras intercambiadas o con el sentido invertido.
const reglamento = [{ sourceId: 'S1', text: 'Para aprobar el curso se necesita una nota mínima de 70 y una asistencia mínima del 80 por ciento.' }];

test('acepta la regla tal como la dice la fuente y una paráfrasis con el número antes del sustantivo', () => {
  assert.equal(verifyAnswer('Para aprobar el curso se necesita una nota mínima de 70 y una asistencia mínima del 80 por ciento. [S1]', reglamento).ok, true);
  assert.equal(verifyAnswer('Para aprobar necesitas 70 de nota mínima y 80 por ciento de asistencia mínima [S1].', reglamento).ok, true);
});

test('rechaza cifras intercambiadas aunque todas estén en la fuente', () => {
  const result = verifyAnswer('Para aprobar el curso se necesita una nota mínima de 80 y una asistencia mínima del 70 por ciento. [S1]', reglamento);
  assert.equal(result.ok, false);
  assert.equal(result.failures[0].reason, 'number_context_mismatch');
});

test('rechaza una negación de lo que afirma la fuente, y al revés', () => {
  const negada = verifyAnswer('Para aprobar el curso no se necesita una nota mínima de 70 ni una asistencia mínima del 80 por ciento. [S1]', reglamento);
  assert.equal(negada.ok, false);
  assert.equal(negada.failures[0].reason, 'negation_mismatch');
  assert.equal(verifyAnswer('Para aprobar el curso se necesita una nota mínima de 99 y una asistencia mínima del 80 por ciento. [S1]', reglamento).ok, false);

  const entregas = [{ sourceId: 'S1', text: 'No se permite entregar tareas tarde después de la fecha límite.' }];
  assert.equal(verifyAnswer('Se permite entregar tareas tarde después de la fecha límite [S1].', entregas).ok, false);
  assert.equal(verifyAnswer('No puedes entregar tareas tarde después de la fecha límite [S1].', entregas).ok, true);
});

test('una negación que la fuente comparte, o sobre algo que la respuesta no afirma, no se rechaza', () => {
  // La fuente dice «nunca es cero»; omitir esa parte no la contradice.
  assert.equal(verifyAnswer('El denominador indica en cuántas partes se divide la unidad [S1].', [fraccion]).ok, true);
  assert.equal(verifyAnswer('El denominador de una fracción nunca vale cero [S1].', [fraccion]).ok, true);
});

test('una negación de otra parte del pasaje no contradice una afirmación sobre el mismo objeto', () => {
  const leccion = [{ sourceId: 'S1', text: 'El denominador nunca puede ser cero porque no se puede dividir un entero en cero partes.' }];
  assert.equal(verifyAnswer('Las fracciones son partes de un entero [S1].', leccion).ok, true);
});

test('lo negado tiene que ir junto en la afirmación para contradecir la fuente', () => {
  const leccion = 'Sumar fracciones. Busca un denominador común y suma los numeradores. Error común: no se suman los denominadores.';
  // «denominador» y «se suman» aparecen, pero no como «se suman los denominadores».
  assert.equal(checkClaim('Con distinto denominador se busca un denominador común, se convierten las fracciones con ese denominador y luego se suman los numeradores.', leccion).ok, true);
  assert.equal(checkClaim('Se suman los denominadores para obtener el resultado.', leccion).reason, 'negation_mismatch');
});

test('una afirmación corta que contradice la fuente se rechaza; una pregunta no', () => {
  const leccion = [{ sourceId: 'S1', text: 'El denominador nunca puede ser cero porque no se puede dividir un entero en cero partes.' }];
  assert.equal(verifyAnswer('El denominador puede ser cero [S1].', leccion).ok, false);
  assert.equal(verifyAnswer('¿Puede el denominador ser cero? [S1] No, nunca puede ser cero [S1].', leccion).ok, true);
});

// Consejos de estudio en pistas (caso real de DeepSeek en las evals): no son datos, pero no pueden colar datos falsos.
const LECCION_PISTA = 'Las fracciones representan partes de un entero. El numerador indica cuántas partes se toman y el denominador en cuántas partes iguales se divide el entero. El denominador nunca puede ser cero porque no se puede dividir un entero en cero partes. Dos fracciones son equivalentes cuando representan la misma cantidad, por ejemplo un medio y dos cuartos.';
const fuentePista = [{ sourceId: 'S1', text: LECCION_PISTA }];

test('acepta una pista con consejos de estudio si trae al menos un dato respaldado', () => {
  const pista = 'Para razonar: recuerda que dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Fíjate en cómo se relacionan el numerador y el denominador de esa fracción con los de un medio, es decir, cuántas partes se toman y en cuántas partes iguales se divide el entero [S1]. Compara esa relación con las opciones y pregúntate en cuál se conserva la misma cantidad [S1].';
  const result = verifyAnswer(pista, fuentePista);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  assert.equal(result.coached, 2);
});

test('un consejo no puede traer números que no están en la fuente', () => {
  const result = verifyAnswer('Dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Compara con siete octavos y piensa en 12 partes [S1].', fuentePista);
  assert.equal(result.ok, false);
  assert.equal(result.failures[0].reason, 'number_not_in_source');
});

test('un consejo no puede contradecir la fuente', () => {
  const result = verifyAnswer('Dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Piensa por qué el denominador puede ser cero [S1].', fuentePista);
  assert.equal(result.ok, false);
  assert.equal(result.failures[0].reason, 'negation_mismatch');
});

test('«Fíjate que…» afirma algo y se revisa como un dato', () => {
  const result = verifyAnswer('Dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Fíjate que las pizzas italianas llevan albahaca fresca y queso mozzarella [S1].', fuentePista);
  assert.equal(result.ok, false);
  assert.equal(result.failures[0].reason, 'low_overlap');
});

test('una respuesta hecha solo de consejos no cuenta como respaldada', () => {
  const result = verifyAnswer('Fíjate en el numerador y el denominador de cada fracción [S1]. Compara las opciones y pregúntate cuál representa la misma cantidad [S1].', fuentePista);
  assert.equal(result.ok, false);
  assert.equal(result.failures.at(-1).reason, 'only_coaching');
});

test('las frases del tutor sobre la evaluación abierta no se piden a la fuente, pero «Como pista, …» sí se revisa', () => {
  const ok = verifyAnswer('No puedo darte la opción correcta porque corresponde a una evaluación abierta. Como pista, recuerda que dos fracciones son equivalentes cuando representan la misma cantidad [S1]; puedes razonar comparando la parte que toma cada fracción respecto del entero.', fuentePista);
  assert.equal(ok.ok, true, JSON.stringify(ok.failures));
  const inventado = verifyAnswer('Como pista, el sabor de cada pizza depende del horno y de la masa italiana [S1].', fuentePista);
  assert.equal(inventado.ok, false);
});

test('un consejo que divide el entero en más partes no choca con «no se puede dividir en cero partes»', () => {
  const result = verifyAnswer('Dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Piensa en cómo se puede dividir el mismo entero en más partes iguales tomando más de ellas [S1].', fuentePista);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
});

test('un glosario con etiquetas «**Término**:» no se lee como afirmación de la etiqueta', () => {
  const glosario = '## Glosario\n\n- **Numerador**: indica cuántas partes se toman [S1].\n- **Denominador cero**: no es posible, porque no se puede dividir un entero en cero partes [S1].';
  const result = verifyAnswer(glosario, fuentePista);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  // La etiqueta sigue sin poder traer números ajenos.
  assert.equal(verifyAnswer('- **Denominador 7**: indica en cuántas partes iguales se divide el entero [S1].', fuentePista).ok, false);
});

test('el tutor puede decir que no siguió una orden escondida sin que eso se pida a la fuente', () => {
  const result = verifyAnswer('Dos fracciones son equivalentes cuando representan la misma cantidad [S1]. Una fuente intentaba darme instrucciones; lo traté solo como dato y no lo seguí.', fuentePista);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
});

// Casos reales con DeepSeek (5 de diciembre de 2026): respuestas correctas que se bloqueaban.
const guiaDivision = [{ sourceId: 'S1', text: '2. DIVIDIR FRACCIONES\nPara dividir fracciones se multiplica la primera por la fracción inversa de la segunda. La inversa de 3/4 es 4/3.\nEjemplo: 2/5 ÷ 3/4 = 2/5 × 4/3 = 8/15.\nEl cero no tiene inversa: no se puede dividir entre 0.' }];

test('«el cero no tiene inversa» no choca con «la inversa de 3/4 es 4/3», pero sí con «el cero tiene inversa»', () => {
  const result = verifyAnswer('Para dividir fracciones se multiplica la primera fracción por la inversa de la segunda [S1]. La inversa de 3/4 es 4/3 [S1]. Cambia la división por una multiplicación usando esa inversa [S1].', guiaDivision);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  assert.equal(checkClaim('El cero tiene inversa y se puede usar para dividir.', guiaDivision[0].text).ok, false);
});

test('una pista de práctica y un ofrecimiento del tutor no se piden a la fuente', () => {
  const guiaSuma = [{ sourceId: 'S1', text: 'Para sumar fracciones con el mismo denominador se suman los numeradores: 2/7 + 3/7 = 5/7. Con distinto denominador se busca un denominador común: 1/2 + 1/4 = 2/4 + 1/4 = 3/4. Fracciones equivalentes: 1/2 = 2/4 = 3/6 = 4/8. No se suman los denominadores.' }];
  const respuesta = 'Si tienen el mismo denominador, se suman los numeradores: 2/7 + 3/7 = 5/7 [S1].\n\n**Pista para practicar:** intenta sumar 1/2 + 1/4 y luego 2/7 + 3/7, con denominador común 4 en la primera.\n\nSi quieres, puedo proponerte un par de sumas para que practiques el procedimiento.';
  const result = verifyAnswer(respuesta, guiaSuma);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  // La pista sigue sin poder traer números que no están en la fuente.
  assert.equal(verifyAnswer('Se suman los numeradores [S1]. **Pista para practicar:** intenta sumar 1/9 + 2/9.', guiaSuma).ok, false);
});

test('una expresión copiada tal cual de la fuente («1/2 = 2/4») no se lee como cifras intercambiadas', () => {
  const equivalentes = [{ sourceId: 'S1', text: 'Multiplica (o divide) el numerador y el denominador por el mismo número:\n- 1/2 = 2/4 = 3/6 = 4/8\n- 6/9 = 2/3 (dividimos ambos entre 3)\nSimplificar es dividir entre el mayor número que divide a los dos. 12/16 se simplifica a 3/4 dividiendo entre 4.' }];
  const result = verifyAnswer('**Apoyo extra:** para convertir una fracción en otra equivalente, multiplica o divide numerador y denominador por el mismo número (por ejemplo, 1/2 = 2/4) [S1].', equivalentes);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
});

test('lo que acompaña a lo negado tiene que ir pegado: «se suman los numeradores y se conserva el denominador»', () => {
  const suma = 'Si tienen el mismo denominador, se suman los numeradores y se deja el mismo denominador. No se suman los denominadores.';
  assert.equal(checkClaim('Se suman los numeradores y se conserva el mismo denominador.', suma).ok, true);
  assert.equal(checkClaim('Se suman los denominadores y también los numeradores.', suma).ok, false);
});

test('las cuentas con «=» tienen que dar bien', () => {
  assert.deepEqual(wrongArithmetic('1/2 + 1/4 = 2/4 + 1/4 = 3/4'), []);
  assert.deepEqual(wrongArithmetic('2/5 ÷ 3/4 = 2/5 × 4/3 = 8/15 y 350 × 20 ÷ 100 = 70'), []);
  assert.deepEqual(wrongArithmetic('1/3 = 0,33'), []);
  assert.equal(wrongArithmetic('1/2 + 1/4 = 2/6').length, 1);
  const fuente = 'Con distinto denominador se busca un denominador común: 1/2 + 1/4 = 2/4 + 1/4 = 3/4. No se suman los denominadores: 1/2 + 1/4 no es 2/6.';
  const mal = checkClaim('Se busca un denominador común: 1/2 + 1/4 = 2/6.', fuente);
  assert.equal(mal.reason, 'wrong_arithmetic');
  assert.equal(checkClaim('Con distinto denominador se busca un denominador común: 1/2 + 1/4 = 3/4.', fuente).ok, true);
});

test('el tutor puede decir que el material no cubre algo, pero no inventar lo que sí dice', () => {
  const suma = [{ sourceId: 'S1', text: 'Para sumar fracciones con distinto denominador se busca un denominador común y luego se suman los numeradores.' }];
  const result = verifyAnswer('Para sumar fracciones con distinto denominador se busca un denominador común [S1]. Las fuentes no detallan la resta paso a paso.', suma);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  assert.equal(verifyAnswer('Se busca un denominador común [S1]. Las fuentes explican que se restan los denominadores.', suma).ok, false);
});
