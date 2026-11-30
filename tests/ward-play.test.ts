import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Pool } from 'pg';
import type { IGeneratedQuiz, IQuizQuestion } from '../lib/quiz-contract';
import { changeAttempt, getAttempt, getWardMap, startWard } from '../lib/server/ward-play';
import { createStudyDatabase } from './study-database-fixture.mjs';

const owner = '10000000-0000-4000-8000-000000000001';
const stranger = '10000000-0000-4000-8000-000000000002';
const studySet = '20000000-0000-4000-8000-000000000001';
const quizId = '20000000-0000-4000-8000-000000000002';
const sourceId = '20000000-0000-4000-8000-000000000003';

const base: IQuizQuestion = {
  id: 'question-1', format: 'multiple_choice', prompt: 'Which cue warrants assessment?',
  originalPrompt: null, topic: 'Assessment', skill: 'Recognize cues',
  choices: [{ id: 'choice-1', text: 'A new symptom' }, { id: 'choice-2', text: 'Lunch menu' },
    { id: 'choice-3', text: 'A new report' }],
  correctChoiceIds: ['choice-1'], rubric: [], rationale: 'Assess new findings promptly.',
  tip: 'Look for a change.', citations: [{ sourceId, position: 1, label: 'Notes',
    sourceTitle: 'Lecture notes', evidence: 'Assess new findings promptly.', evidenceType: 'quote' }],
};

async function fixture() {
  const database = await createStudyDatabase(true, true);
  await database.query('insert into auth.users values ($1), ($2)', [owner, stranger]);
  await database.query('insert into study_sets (id,owner_id,title) values ($1,$2,$3)',
    [studySet, owner, 'Exam']);
  const quiz: IGeneratedQuiz = {
    title: 'First generated quiz', model: 'fixture', objectives: [], sourceIssues: [],
    supplemental: [],
    questions: [
      base,
      { ...base, id: 'question-2', format: 'select_all', correctChoiceIds: ['choice-1', 'choice-3'] },
      ...[3, 4, 5].map(index => ({ ...base, id: `question-${index}` })),
      { ...base, id: 'question-6', format: 'short_response', topic: 'Teaching', choices: [],
        correctChoiceIds: [], rubric: [{ criterion: 'Describe a relevant change', weight: 100 }] },
    ],
  };
  await database.query(`
    insert into quiz_generation_jobs (id, owner_id, study_set_id, difficulty,
      status, source_ids, storage_tokens, quiz)
    values ($1,$2,$3,'hard','completed',$4,'{}',$5)
  `, [quizId, owner, studySet, [sourceId], JSON.stringify(quiz)]);
  return { database, server: database as unknown as Pick<Pool, 'query'> };
}

test('resumes one saved ward, grades exact selections, and unlocks at 80%', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  assert.equal((await getWardMap(server, owner, quizId)).wards[1].isUnlocked, false);
  await assert.rejects(startWard(server, owner, quizId, 1, false), { status: 409 });
  const repeatedStart = randomUUID();
  const ids = await Promise.all([
    startWard(server, owner, quizId, 0, true),
    startWard(server, owner, quizId, 0, false, repeatedStart),
  ]);
  assert.equal(ids[0], ids[1]);
  const id = ids[0];
  const started = await getAttempt(server, owner, id);
  assert.equal(started.timed, true);
  assert.equal(started.feedback, null);
  assert.equal('correctChoiceIds' in started.question, false);
  await assert.rejects(getAttempt(server, stranger, id), { status: 404 });
  await assert.rejects(getWardMap(server, stranger, quizId), { status: 404 });
  await assert.rejects(changeAttempt(server, owner, id,
    { action: 'advance', questionId: started.question.id }), { status: 409 });

  for (let index = 1; index <= 5; index += 1) {
    const questionId = `question-${index}`;
    const grade = await changeAttempt(server, owner, id, {
      action: 'answer', questionId, choiceIds: ['choice-1'], response: '',
    });
    assert.equal(grade.feedback?.score, index === 2 ? 0 : 100);
    const resumed = await getAttempt(server, owner, id);
    assert.equal(resumed.cursor, index - 1);
    assert.equal(resumed.feedback?.citations[0].label, 'Notes');
    if (index === 2) {
      const repeated = await changeAttempt(server, owner, id, {
        action: 'answer', questionId, choiceIds: ['choice-1', 'choice-3'], response: '',
      });
      assert.equal(repeated.feedback?.score, 0);
    }
    await changeAttempt(server, owner, id, { action: 'advance', questionId });
  }
  assert.equal((await getAttempt(server, owner, id)).score, 80);
  assert.equal(await startWard(server, owner, quizId, 0, false, repeatedStart), id);
  assert.equal((await getWardMap(server, owner, quizId)).wards[1].isUnlocked, true);

  const hard = await startWard(server, owner, quizId, 1, false);
  const answer = { action: 'answer', questionId: 'question-6', choiceIds: [],
    response: 'Explain the new symptom.' } as const;
  const request = { ...answer, choiceIds: [] };
  await assert.rejects(changeAttempt(server, owner, hard, request, async () => {
    throw new Error('Unavailable');
  }), { status: 503 });
  assert.equal((await getAttempt(server, owner, hard)).feedback, null);
  const begun = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const grading = changeAttempt(server, owner, hard, request, async () => {
    begun.resolve();
    await finish.promise;
    return { score: 60, rubric: [{ criterion: 'Describe a relevant change', weight: 100,
      earned: 60, explanation: 'Name the change and what to monitor.' }] };
  });
  try {
    await begun.promise;
    await assert.rejects(changeAttempt(server, owner, hard, request, async () => {
      assert.fail('Concurrent requests should not run a second grade.');
    }), { status: 409 });
  } finally {
    finish.resolve();
  }
  const partial = await grading;
  assert.equal(partial.feedback?.rubric[0].earned, 60);
  await changeAttempt(server, owner, hard, { action: 'advance', questionId: 'question-6' });
  assert.equal((await getAttempt(server, owner, hard)).score, 60);
});
