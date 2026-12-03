import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCourseGrade } from '../src/utils/gradeCalculation.js';

const grade = (components, extra = {}) => {
  const result = calculateCourseGrade({ components, bonuses: [], bonusCap: 1, scale: 100, step: 1, passingScore: 70, ...extra });
  delete result.unroundedDetail;
  return result;
};

test('combina pesos y redondea solo después de sumar el bono', () => {
  const components = [{ weight: 50, scores: ['69.4'] }, { weight: 50, scores: ['69.6'] }];
  assert.deepEqual(grade(components), { unrounded: 69.5, rounded: 70, passed: true });
  assert.deepEqual(grade([{ weight: 100, scores: ['69.49'] }]), { unrounded: 69.49, rounded: 69, passed: false });
  assert.deepEqual(grade([{ weight: 100, scores: ['68.5'] }], { bonuses: ['0.1', '0.1'], bonusCap: '0.1' }),
    { unrounded: 69.5, rounded: 70, passed: true });
});

test('reparte los pesos de componentes sin notas y admite media unidad', () => {
  assert.deepEqual(grade([{ weight: 40, scores: ['67.5'] }, { weight: 60, scores: [] }],
    { scale: 10, step: '0.5', passingScore: 7 }), { unrounded: 6.75, rounded: 7, passed: true });
  assert.deepEqual(grade([{ weight: 100, scores: [] }]), { unrounded: null, rounded: null, passed: null });
});

test('mantiene la precisión de los promedios y limita la nota a la escala', () => {
  assert.deepEqual(grade([{ weight: 100, scores: ['69.49', '69.50', '69.51'] }]), { unrounded: 69.5, rounded: 70, passed: true });
  assert.deepEqual(grade([{ weight: 100, scores: [100] }], { bonuses: [1], bonusCap: 1 }), { unrounded: 100, rounded: 100, passed: true });
  assert.throws(() => grade([{ weight: 100, scores: [101] }]), RangeError);
});

test('calcula fracciones de puntos sin redondear porcentajes intermedios', () => {
  const scores = [{ points: 2, maxPoints: 3 }, { points: 1, maxPoints: 3 }, { points: '0.085', maxPoints: 1 }];
  assert.deepEqual(grade([{ weight: 100, scores }]), { unrounded: 36.17, rounded: 36, passed: false });
  assert.throws(() => grade([{ weight: 100, scores: [{ points: 1, maxPoints: 0 }] }]), RangeError);
});

test('combina cientos de notas sin hacer crecer innecesariamente las fracciones', () => {
  const scores = Array.from({ length: 500 }, () => ({ points: 1, maxPoints: 3 }));
  assert.deepEqual(grade([{ weight: 100, scores }]), { unrounded: 33.33, rounded: 33, passed: false });
});

test('el detalle no muestra una mitad falsa cuando el valor queda debajo del límite', () => {
  const result = calculateCourseGrade({ components: [{ weight: 100, scores: ['69.4999'] }], bonuses: [], bonusCap: 0, scale: 100, step: 1, passingScore: 70 });
  assert.equal(result.unroundedDetail, '69.4999');
  assert.equal(result.rounded, 69);
});
