import { completedAnswerReview } from '../../lib/answer-review';
import { publicPlayQuiz } from '../../lib/public-play-quiz';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPublicationPreview } from '../../lib/quiz-publication-preview';
import { parseClozePrompt } from '../../lib/cloze-prompt';
import { explainWardAnswer } from '../../lib/ward-contract';
import { sampleQuestions } from '../../app/sample/questions';
import { gradeWardAnswer, scoreSelectedAnswer } from '../../lib/solo-scoring';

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


test('maps cloze markers without removing unrelated clinical brackets', () => {
  const question = sampleQuestions[2];
  assert.equal(question.format, 'cloze');
  const cases = [
    'Check [assessment] and [reference] [SpO₂].',
    'Check [Blank 1] and {{dropdown 2}} [SpO₂].',
    'Check [____] and ___ [SpO₂].',
  ];
  for (const prompt of cases) {
    const result = parseClozePrompt(prompt, question.blanks);
    assert.equal(result.isInline, true);
    assert.deepEqual(result.parts, [
      { type: 'text', text: 'Check ' },
      { type: 'blank', index: 0 },
      { type: 'text', text: ' and ' },
      { type: 'blank', index: 1 },
      { type: 'text', text: ' [SpO₂].' },
    ]);
  }
  assert.equal(parseClozePrompt('Check [reference].', question.blanks).isInline, false);
  assert.equal(parseClozePrompt('Check [1], [2], and [1].', question.blanks).isInline, false);
  assert.equal(parseClozePrompt('Compare these findings.', question.blanks).isInline, false);
});

test('explains select-all deductions and legacy grades', () => {
  const item = sampleQuestions[1];
  const answer = { choiceIds: ['cues-0', 'cues-2'], score: 0 };
  const shared = { type: 'select_all', correct: ['New confusion'],
    incorrect: ['A request for another blanket'], missed: ['Sudden difficulty breathing'] };
  assert.deepEqual(explainWardAnswer(item, answer, 2),
    { ...shared, deductions: 1, earned: 0, possible: 2, isAllOrNothing: false });
  assert.deepEqual(explainWardAnswer(item, answer),
    { ...shared, deductions: 0, earned: 0, possible: 1, isAllOrNothing: true });
});


test('publication preview projects only reviewed quiz fields and strips embedded web links', () => {
  const cloze = sampleQuestions[2];
  const secret = 'private-source-deck';
  const preview = createPublicationPreview({
    title: 'Test quiz', description: 'Study https://storage.example.test/private?token=secret',
    model: secret,
    questions: [{ ...cloze, originalPrompt: secret,
      citations: [{ sourceId: secret, sourceTitle: secret, evidence: secret, label: secret,
        position: 1 }] }],
    sourceIssues: [], objectives: [], supplemental: [{ title: secret, detail: secret, citations: [] }],
  });
  assert.equal(preview.description, 'Study [link removed]');
  assert.equal(preview.questions[0].prompt, 'Check [Blank 1] and compare it with [Blank 2].');
  assert.deepEqual(preview.questions[0].groups[0], {
    label: 'Blank 1', choices: [{ text: 'Oxygen saturation', isCorrect: true },
      { text: 'Meal preferences', isCorrect: false }],
  });
  const serialized = JSON.stringify(preview);
  assert.doesNotMatch(serialized, /private-source-deck|storage\.example|token=secret|"sourceId"/);
});

test('public play retains structured question grading with fresh public identifiers', () => {
  const quiz = publicPlayQuiz({ title: 'Public practice', model: 'private',
    formatVersion: 2, questions: sampleQuestions,
    objectives: [], supplemental: [], sourceIssues: [] });
  assert.deepEqual(quiz.questions.map(question => question.format),
    ['multiple_choice', 'select_all', 'cloze', 'bow_tie', 'multiple_choice']);
  for (const question of quiz.questions) {
    assert.deepEqual(gradeWardAnswer(question, question.correctChoiceIds, null, 2),
      { accuracyPoints: 100, speedPoints: 0 });
    assert.deepEqual(question.citations, []);
  }
  assert.doesNotMatch(JSON.stringify(quiz), /Sample lesson|first-shift|"sourceId"/);
});


test('completed review covers every format and keeps saved outcomes without regrading or early case disclosure', () => {
  const answers = sampleQuestions.map((question, index) => ({
    questionId: question.id, choiceIds: question.correctChoiceIds, response: '', score: index === 0 ? 37 : 100,
  }));
  const before = JSON.stringify(answers);
  const review = completedAnswerReview(sampleQuestions, answers, 2);
  assert.equal(review.length, 5);
  assert.deepEqual(review.map(item => item.question.format), sampleQuestions.map(item => item.format));
  assert.equal(review[0].feedback.score, 37);
  assert.equal(review[2].feedback.breakdown?.type, 'groups');
  assert.equal(review[3].feedback.breakdown?.type, 'groups');
  assert.equal(review[0].feedback.rationale, sampleQuestions[0].rationale);
  assert.equal(JSON.stringify(answers), before);
  assert.deepEqual(completedAnswerReview(sampleQuestions, [answers[2]], 2, { start: 2, count: 1 }), []);
  assert.equal(completedAnswerReview(sampleQuestions, answers, 2, { start: 1, count: 2 }).length, 2);
});
