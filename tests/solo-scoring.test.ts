import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreSelectedAnswer } from '../lib/solo-scoring';

test('rewards exact choices with a linearly decreasing speed bonus', () => {
  assert.deepEqual(scoreSelectedAnswer('multiple_choice', ['a'], ['a'], 0),
    { accuracyPoints: 100, speedPoints: 100 });
  assert.deepEqual(scoreSelectedAnswer('multiple_choice', ['a'], ['a'], 15_000),
    { accuracyPoints: 100, speedPoints: 50 });
  assert.deepEqual(scoreSelectedAnswer('multiple_choice', ['a'], ['a'], 12_600),
    { accuracyPoints: 100, speedPoints: 58 });
  assert.deepEqual(scoreSelectedAnswer('multiple_choice', ['a'], ['a'], 31_000),
    { accuracyPoints: 100, speedPoints: 0 });
  assert.deepEqual(scoreSelectedAnswer('select_all', ['b', 'a'], ['a', 'b'], 22_500),
    { accuracyPoints: 100, speedPoints: 50 });
  assert.deepEqual(scoreSelectedAnswer('select_all', ['a'], ['a', 'b'], 0),
    { accuracyPoints: 0, speedPoints: 0 });
  assert.deepEqual(scoreSelectedAnswer('select_all', ['a', 'a'], ['a', 'b'], 0),
    { accuracyPoints: 0, speedPoints: 0 });
});
