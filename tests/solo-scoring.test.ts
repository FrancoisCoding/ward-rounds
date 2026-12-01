import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleQuestions } from '../app/sample/questions';
import { gradeWardAnswer, scoreSelectedAnswer } from '../lib/solo-scoring';

test('applies versioned partial credit without a speed bonus', () => {
  const selectAll = sampleQuestions[1];
  const cloze = sampleQuestions[2];
  const bowTie = sampleQuestions[3];
  assert.equal(selectAll.format, 'select_all');
  assert.equal(cloze.format, 'cloze');
  assert.equal(bowTie.format, 'bow_tie');
  assert.deepEqual(gradeWardAnswer({ ...selectAll, correctChoiceIds: ['cues-0', 'cues-1', 'cues-2'] },
    ['cues-0', 'cues-1', 'cues-3'], 0, 2), { accuracyPoints: 33.33, speedPoints: 0 });
  assert.deepEqual(gradeWardAnswer(selectAll, ['cues-0'], 0), { accuracyPoints: 0, speedPoints: 0 });

  const thirdBlank = { id: 'priority', label: 'Priority', choices: [
    { id: 'priority-0', text: 'Assess' }, { id: 'priority-1', text: 'Delay' },
  ] };
  assert.deepEqual(gradeWardAnswer({ ...cloze, blanks: [...cloze.blanks, thirdBlank],
    correctChoiceIds: [...cloze.correctChoiceIds, 'priority-0'] },
  ['assessment-0', 'reference-0', 'priority-1'], 0, 2), { accuracyPoints: 66.67, speedPoints: 0 });
  assert.equal(gradeWardAnswer(cloze, ['assessment-0', 'assessment-1'], 0, 2), null);

  assert.deepEqual(gradeWardAnswer(bowTie,
    ['condition-1', 'intervention-0', 'intervention-1', 'evaluation-0', 'evaluation-1'], 0, 2),
  { accuracyPoints: 80, speedPoints: 0 });
  assert.equal(gradeWardAnswer(bowTie, ['condition-0', 'intervention-0', 'intervention-0',
    'evaluation-0', 'evaluation-1'], 0, 2), null);
});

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
