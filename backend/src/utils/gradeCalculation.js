// Fracciones exactas para combinar notas y bonos antes del redondeo final.
function decimal(value) {
  const text = String(value);
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new RangeError('Se esperaba un decimal no negativo.');
  const [whole, decimals = ''] = text.split('.');
  return { n: BigInt(whole + decimals), d: 10n ** BigInt(decimals.length) };
}

function fraction(n, d) {
  let a = n;
  let b = d;
  while (b) [a, b] = [b, a % b];
  return { n: n / a, d: d / a };
}
const add = (a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
const multiply = (a, b) => fraction(a.n * b.n, a.d * b.d);
const divide = (a, b) => {
  if (b.n === 0n) throw new RangeError('No se puede dividir entre cero.');
  return fraction(a.n * b.d, a.d * b.n);
};
const min = (a, b) => (a.n * b.d <= b.n * a.d ? a : b);
const greater = (a, b) => a.n * b.d > b.n * a.d;
const roundUnits = (value, step) => {
  const units = divide(value, step);
  return (2n * units.n + units.d) / (2n * units.d);
};
const roundedNumber = (value, step) => Number(roundUnits(value, step) * step.n) / Number(step.d);
const zero = () => decimal(0);
function decimalDetail(value) {
  const whole = value.n / value.d;
  let remainder = value.n % value.d;
  let digits = '';
  while (remainder && digits.length < 10) {
    remainder *= 10n;
    digits += String(remainder / value.d);
    remainder %= value.d;
  }
  return `${whole}${digits ? `.${digits}` : ''}${remainder ? '…' : ''}`;
}

// Recibe notas de cada componente en porcentaje y bonos en escala 0–10.
export function calculateCourseGrade({ components, bonuses, bonusCap, scale = 10, step = '0.1', passingScore = 7 }) {
  if (scale !== 10 && scale !== 100) throw new RangeError('La escala debe ser 10 o 100.');
  const limit = decimal(100);
  const parts = components.map(({ scores, weight }) => {
    const w = decimal(weight);
    if (greater(w, limit)) throw new RangeError('El peso no puede superar 100.');
    const values = scores.map((score) => {
      const value = score !== null && typeof score === 'object'
        ? divide(multiply(decimal(score.points), limit), decimal(score.maxPoints))
        : decimal(score);
      if (greater(value, limit)) throw new RangeError('El porcentaje no puede superar 100.');
      return value;
    });
    return { weight: w, average: values.length ? divide(values.reduce(add, zero()), decimal(values.length)) : null };
  }).filter((part) => part.average && part.weight.n > 0n);
  const weights = parts.reduce((sum, part) => add(sum, part.weight), zero());
  if (!weights.n) return { unrounded: null, rounded: null, passed: null };
  const basePct = divide(parts.reduce((sum, part) => add(sum, multiply(part.average, part.weight)), zero()), weights);
  const cap = decimal(bonusCap);
  const earned = bonuses.map(decimal).reduce(add, zero());
  const bonus = min(cap, earned);
  const scaled = decimal(scale);
  const base = divide(multiply(basePct, scaled), limit);
  const final = min(scaled, add(base, divide(multiply(bonus, scaled), decimal(10))));
  const increment = decimal(step);
  if (!increment.n || greater(increment, scaled)) throw new RangeError('Intervalo de redondeo no válido.');
  const minimum = decimal(passingScore);
  if (greater(minimum, scaled)) throw new RangeError('La nota mínima supera la escala.');
  const roundedUnits = roundUnits(final, increment);
  const rounded = { n: roundedUnits * increment.n, d: increment.d };
  return {
    unrounded: roundedNumber(final, decimal('0.01')),
    unroundedDetail: decimalDetail(final),
    rounded: roundedNumber(min(rounded, scaled), decimal('0.01')),
    passed: !greater(minimum, min(rounded, scaled)),
  };
}
