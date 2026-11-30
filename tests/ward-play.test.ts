import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Pool } from 'pg';
import type { IGeneratedQuiz, IQuizQuestion } from '../lib/quiz-contract';
import {
  changeAttempt, getAttempt, getWardMap, getWardScoreboard, startWard,
} from '../lib/server/ward-play';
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
      { ...base, id: 'question-7', format: 'short_response', topic: 'Teaching', choices: [],
        correctChoiceIds: [], rubric: [{ criterion: 'Describe a relevant change', weight: 100 }] },
      { ...base, id: 'question-8', topic: 'Follow-up' },
      { ...base, id: 'question-9', topic: 'Follow-up' },
    ],
  };
  await database.query(`
    insert into quiz_generation_jobs (id, owner_id, study_set_id, difficulty,
      status, source_ids, storage_tokens, quiz)
    values ($1,$2,$3,'hard','completed',$4,'{}',$5)
  `, [quizId, owner, studySet, [sourceId], JSON.stringify(quiz)]);
  return { database, quiz, server: database as unknown as Pick<Pool, 'query'> };
}

test('groups mismatched topics and rebalances a full ward followed by one question',
  async context => {
    const { database, quiz, server } = await fixture();
    context.after(() => database.close());
    const replaceQuestions = (questions: IQuizQuestion[]) => database.query(
      'update quiz_generation_jobs set quiz = $2 where id = $1',
      [quizId, JSON.stringify({ ...quiz, questions })],
    );
    const counts = async () => (await getWardMap(server, owner, quizId)).wards
      .map(ward => ward.questionCount);
    await replaceQuestions([base]);
    assert.deepEqual(await counts(), []);
    await assert.rejects(startWard(server, owner, quizId, 0, false), { status: 404 });

    await replaceQuestions(Array.from({ length: 6 }, (_, index) => ({
      ...base, id: `question-${index + 1}`,
    })));
    assert.deepEqual(await counts(), [4, 2]);
    const first = await startWard(server, owner, quizId, 0, false);
    assert.equal((await getAttempt(server, owner, first)).questionCount, 4);
    assert.equal((await getAttempt(server, owner, first)).question.id, 'question-1');
  });

test('groups a three-topic quiz into one ward and keeps prior one-question attempts separate',
  async context => {
    const { database, quiz, server } = await fixture();
    context.after(() => database.close());
    const questions = [base, { ...base, id: 'question-2', topic: 'Teaching' },
      { ...base, id: 'question-3', topic: 'Follow-up' }];
    await database.query('update quiz_generation_jobs set quiz = $2 where id = $1',
      [quizId, JSON.stringify({ ...quiz, questions })]);
    const previous = randomUUID();
    const finished = randomUUID();
    await database.query(`
      insert into quiz_attempts (id, quiz_id, owner_id, ward_index, question_start, question_count,
        timed, answers, completed_at, score, points_total, scoring_version)
      values ($1,$3,$4,0,0,1,false,'[]',null,null,null,1),
        ($2,$3,$4,1,1,1,false,'[{}]',now(),100,200,1)
    `, [previous, finished, quizId, owner]);
    const map = await getWardMap(server, owner, quizId);
    assert.deepEqual(map.wards.map(ward => [ward.title, ward.questionCount, ward.bestScore]),
      [['Mixed topics', 3, null]]);
    assert.deepEqual(map.previousAttempts.map(attempt => [attempt.id, attempt.isComplete]),
      [[previous, false], [finished, true]]);
    const previousAttempt = await getAttempt(server, owner, previous);
    assert.equal(previousAttempt.isPreviousLayout, true);
    assert.equal(previousAttempt.questionCount, 1);
    const next = await startWard(server, owner, quizId, 0, true);
    assert.notEqual(next, previous);
    assert.equal((await getAttempt(server, owner, next)).questionCount, 3);
    assert.deepEqual((await getWardScoreboard(server, owner, quizId, 0)).recentAttempts, []);
    assert.equal((await getWardScoreboard(server, owner, quizId, 1, 0, finished)).bestPoints, 200);
  });

test('deletes a finished quiz and its saved ward attempts', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const attempt = await startWard(server, owner, quizId, 0, false, randomUUID());
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await database.query("select public.manage_quiz_generation($1, $2, 'delete')", [studySet, quizId]);
  await database.exec('reset role');
  await assert.rejects(getWardMap(server, owner, quizId), { status: 404 });
  await assert.rejects(getAttempt(server, owner, attempt), { status: 404 });
});

test('saves timers and points, keeps older history, and unlocks by accuracy', async context => {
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
  await assert.rejects(getAttempt(server, owner, id, studySet), { status: 404 });
  await assert.rejects(changeAttempt(server, owner, id, {
    action: 'answer', questionId: 'question-1', choiceIds: ['choice-1'], response: '',
  }), { status: 409 });
  const started = await getAttempt(server, owner, id);
  assert.ok(started.questionStartedAt);
  assert.ok(started.questionElapsedMs !== null);
  assert.equal((await getAttempt(server, owner, id)).questionStartedAt, started.questionStartedAt);
  assert.equal(started.feedback, null);
  assert.equal('correctChoiceIds' in started.question, false);
  await assert.rejects(changeAttempt(server, owner, id, {
    action: 'answer', questionId: 'question-1', choiceIds: ['choice-1'], response: '',
  }, new Date(Date.parse(started.questionStartedAt) - 1)), { status: 409 });
  await assert.rejects(getAttempt(server, stranger, id), { status: 404 });
  await assert.rejects(getWardMap(server, stranger, quizId), { status: 404 });
  await assert.rejects(changeAttempt(server, owner, id,
    { action: 'advance', questionId: started.question.id }), { status: 409 });

  for (let index = 1; index <= 5; index += 1) {
    const questionId = `question-${index}`;
    const current = await getAttempt(server, owner, id);
    assert.ok(current.questionStartedAt);
    const elapsed = index === 1 ? 15000 : index === 2 ? 200 : 46000;
    const submittedAt = new Date(Date.parse(current.questionStartedAt) + elapsed);
    const grade = await changeAttempt(server, owner, id, {
      action: 'answer', questionId, choiceIds: ['choice-1'], response: '',
    }, submittedAt);
    assert.equal(grade.feedback?.score, index === 2 ? 0 : 100);
    assert.equal(grade.feedback?.speedPoints, index === 1 ? 50 : 0);
    assert.equal(grade.feedback?.elapsedMs, elapsed);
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
  const result = await getAttempt(server, owner, id);
  assert.equal(result.score, 80);
  assert.equal(result.totalPoints, 450);
  assert.equal(await startWard(server, owner, quizId, 0, false, repeatedStart), id);
  assert.equal((await getWardMap(server, owner, quizId)).wards[1].isUnlocked, true);

  const legacyId = randomUUID();
  await database.query(`
    insert into quiz_attempts (id, quiz_id, owner_id, ward_index, question_start, question_count,
      cursor, timed, answers, score, completed_at, scoring_version)
    values ($1, $2, $3, 0, 0, 5, 4, false, '[{},{},{},{},{}]', 100, '2025-01-01', 0)
  `, [legacyId, quizId, owner]);
  const board = await getWardScoreboard(server, owner, quizId, 0);
  assert.equal(board.bestPoints, 450);
  assert.deepEqual(board.recentAttempts.map(row => [row.id, row.accuracy, row.points]), [
    [id, 80, 450], [legacyId, 100, null],
  ]);
  await assert.rejects(getWardScoreboard(server, stranger, quizId, 0), { status: 404 });
});

test('allows a completed self-review ward to advance without an accuracy score', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  await database.query(`
    insert into quiz_attempts (quiz_id, owner_id, ward_index, question_start, question_count,
      cursor, timed, answers, score, completed_at, scoring_version)
    values ($1, $2, 0, 0, 5, 4, false, '[{},{},{},{},{}]', 100, now(), 0)
  `, [quizId, owner]);
  const review = await startWard(server, owner, quizId, 1, true);
  assert.equal((await getAttempt(server, owner, review)).questionStartedAt, null);
  const answer = await changeAttempt(server, owner, review, {
    action: 'answer', questionId: 'question-6', choiceIds: [], response: 'Explain the symptom.',
  });
  assert.equal(answer.feedback?.rubric[0].criterion, 'Describe a relevant change');
  assert.equal(answer.totalPoints, null);
  const reviewNext = await changeAttempt(server, owner, review,
    { action: 'advance', questionId: 'question-6' });
  assert.equal(reviewNext.question.id, 'question-7');
  await changeAttempt(server, owner, review, {
    action: 'answer', questionId: 'question-7', choiceIds: [], response: 'Explain the change.',
  });
  const result = await changeAttempt(server, owner, review, {
    action: 'advance', questionId: 'question-7',
  });
  assert.ok(result.completedAt);
  assert.equal(result.score, null);
  assert.equal((await getWardMap(server, owner, quizId)).wards[2].isUnlocked, true);
  assert.ok(await startWard(server, owner, quizId, 2, true));
});

test('keeps awarded rubric grades and ward clocks for older active attempts', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const id = randomUUID();
  const answer = [{
    questionId: 'question-6', choiceIds: [], response: 'A prior response.', score: 60,
    rubric: [{ criterion: 'Describe a relevant change', weight: 100, earned: 60,
      explanation: 'Include a comparison to baseline.' }],
  }];
  await database.query(`
    insert into quiz_attempts (id, quiz_id, owner_id, ward_index, question_start, question_count,
      timed, answers, started_at, scoring_version)
    values ($1, $2, $3, 1, 5, 1, true, $4, now() - interval '10 seconds', 0)
  `, [id, quizId, owner, JSON.stringify(answer)]);
  const saved = await getAttempt(server, owner, id);
  assert.equal(saved.usesSpeedPoints, false);
  assert.ok(saved.questionElapsedMs !== null && saved.questionElapsedMs >= 10000);
  assert.equal(saved.feedback?.previousGrade?.[0].earned, 60);
  const completed = await changeAttempt(server, owner, id,
    { action: 'advance', questionId: 'question-6' });
  assert.equal(completed.score, 60);
  assert.equal(completed.totalPoints, null);
});
