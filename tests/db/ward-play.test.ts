import { medicationQuestion } from '../support/medication-fixture';
import { readStudyOverview } from '../../lib/server/study-overview';
import assert from 'node:assert/strict';
import { readProgressHistory } from '../../lib/server/progress-history';
import { historyFiltersSchema } from '../../lib/progress-history';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { testDatabase } from '../support/database-adapter';
import { sampleQuestions } from '../../app/sample/questions';
import type { IAttemptView } from '../../lib/ward-contract';
import type { IGeneratedQuiz, IQuizQuestion } from '../../lib/quiz-contract';
import {
  changeAttempt, getAttempt, getWardMap, getWardScoreboard, startWard,
} from '../../lib/server/ward-play';
import { moderationQueueSchema, moderationReportSchema } from '../../lib/quiz-reports';
import { featuredQuizzesSchema } from '../../lib/quiz-discovery';
import { leaderboardSchema } from '../../lib/quiz-leaderboard';
import { quizCommentsSchema } from '../../lib/quiz-comments';
import { quizPublicationActionSchema, publicQuizSchema } from '../../lib/quiz-publication';
import { changeQuizPublication } from '../../lib/server/quiz-publication';
import { questionEditFields } from '../../lib/quiz-question-edit';
import { saveQuizQuestion } from '../../lib/server/quiz-question-edit';
import { createPracticeQuiz } from '../../lib/server/practice-quiz';
import { changeQuizHighlight, readQuizHighlights } from '../../lib/server/quiz-highlights';
import { readStudyPlan, updateExamDate } from '../../lib/server/study-progress';
import { publicQuizPlay } from '../../lib/server/public-quiz-play';
import { publicPlayQuiz } from '../../lib/public-play-quiz';
import { processNextQuiz } from '../../lib/server/quiz-worker';
import { createStudyDatabase } from '../support/study-database-fixture.mjs';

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
  return { database, quiz, server: testDatabase(database) };
}

test('integrated cases withhold private and public marks until all stages are saved', async context => {
  const { database, quiz, server } = await fixture();
  context.after(() => database.close());
  quiz.formatVersion = 2;
  quiz.questions = [1, 2, 3].map((position) => ({
    ...base, id: 'stage-' + position,
    format: position === 3 ? 'select_all' : 'multiple_choice',
    correctChoiceIds: position === 3 ? ['choice-1', 'choice-3'] : ['choice-1'],
    caseStudy: { id: 'patient', position, feedbackVersion: 1, diagnosisKind: 'medical_condition',
      title: 'Fictional patient', assessment: 'A new finding.', notes: 'Source-supported chart.',
      ...(position > 1 ? { update: 'Update ' + position } : {}) },
  }));
  await database.query('UPDATE quiz_generation_jobs SET quiz=$2 WHERE id=$1',
    [quizId, JSON.stringify(quiz)]);
  const id = await startWard(server, owner, quizId, 0, false);
  assert.equal((await getWardMap(server, owner, quizId)).wards[0].questionCount, 3);
  for (let position = 0; position < 3; position++) {
    const view = await changeAttempt(server, owner, id, { action: 'answer',
      questionId: quiz.questions[position].id,
      choiceIds: [position === 0 ? 'choice-2' : 'choice-1'], response: '' });
    if (position < 2) {
      assert.equal(view.feedback, null);
      assert.equal(view.accuracyPoints, 0);
      assert.equal(view.correctStreak, 0);
      assert.equal(view.caseReview, undefined);
      assert.equal(view.completedReview, undefined);
      assert.ok(view.submittedAnswer);
      assert.doesNotMatch(JSON.stringify(view), /correctChoiceIds|rationale|"score":100|Update 3/);
      assert.equal((await getAttempt(server, owner, id)).feedback, null);
      await changeAttempt(server, owner, id, { action: 'advance', questionId: quiz.questions[position].id });
    } else {
      assert.equal(view.accuracyPoints, 150);
      assert.deepEqual(view.caseReview?.map((item) => item.feedback.score), [0, 100, 50]);
      const duplicate = await changeAttempt(server, owner, id, { action: 'answer',
        questionId: quiz.questions[position].id, choiceIds: ['choice-1'], response: '' });
      assert.equal(duplicate.accuracyPoints, 150);
    }
  }
  const completed = await changeAttempt(server, owner, id,
    { action: 'advance', questionId: quiz.questions[2].id });
  assert.equal(completed.score, 50);
  await assert.rejects(getAttempt(server, stranger, id), { status: 404 });

  const transactional = { connect: async () => ({ query: server.query, release() {} }) };
  await changeQuizPublication(transactional, { owner, setId: studySet, quizId }, {
    action: 'publish', publicationId: null, revision: 0, displayName: 'Nursing club',
    hasSharingPermission: true, hasRemovedIdentifiers: true,
  });
  const identity = { quizId, actorHash: 'case-player', owner: null };
  const open = await publicQuizPlay(transactional, identity, { type: 'start', timed: false });
  assert.ok(open);
  for (let position = 0; position < 3; position++) {
    const before = await publicQuizPlay(transactional, identity, { type: 'read' });
    assert.ok(before);
    const view = await publicQuizPlay(transactional, identity, { type: 'change', input: {
      action: 'answer', questionId: before.question.id,
      choiceIds: [position === 0 ? 'g1-c2' : 'g1-c1'], response: '',
    } });
    assert.ok(view);
    if (position < 2) {
      assert.equal(view.totalPoints, 0);
      assert.equal(view.correctStreak, 0);
      assert.equal(view.feedback, null);
      assert.doesNotMatch(JSON.stringify(view), /correctChoiceIds|rationale|sourceId|Lecture notes/);
      await publicQuizPlay(transactional, identity, { type: 'change', input: {
        action: 'advance', questionId: before.question.id,
      } });
    } else {
      assert.equal(view.totalPoints, 150);
      assert.equal(view.caseReview?.length, 3);
      assert.doesNotMatch(JSON.stringify(view), /sourceId|Lecture notes/);
    }
  }
});

test('correct streaks resume from disclosed marks and stay unchanged during a pending case', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  quiz.formatVersion = 2;
  quiz.questions = [base, { ...base, id: 'standalone-2' }, ...[1, 2, 3].map(position => ({
    ...base, id: 'stage-' + position,
    format: position === 3 ? 'select_all' as const : 'multiple_choice' as const,
    correctChoiceIds: position === 3 ? ['choice-1', 'choice-3'] : ['choice-1'],
    caseStudy: { id: 'patient', position, feedbackVersion: 1 as const,
      diagnosisKind: 'medical_condition' as const, title: 'Patient', assessment: 'A changed cue.',
      notes: 'Source-backed context.' },
  }))];
  await database.query('UPDATE quiz_generation_jobs SET quiz=$2 WHERE id=$1',
    [quizId, JSON.stringify(quiz)]);
  const id = await startWard(server, owner, quizId, 0, false);
  for (const [index, question] of quiz.questions.entries()) {
    const view = await changeAttempt(server, owner, id, { action: 'answer', questionId: question.id,
      choiceIds: [index === 2 ? 'choice-2' : 'choice-1'], response: '' });
    assert.equal(view.correctStreak, index === 4 ? 0 : Math.min(index + 1, 2));
    assert.equal((await getAttempt(server, owner, id)).correctStreak, view.correctStreak);
    await changeAttempt(server, owner, id, { action: 'advance', questionId: question.id });
  }
  assert.equal((await getAttempt(server, owner, id)).score, 70);
});

test('personal comparisons exclude other timing modes, actors, and quiz revisions', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  async function finish(timed: boolean, correct: boolean) {
    const id = await startWard(server, owner, quizId, 0, timed);
    for (const question of quiz.questions.slice(0, 5)) {
      await getAttempt(server, owner, id);
      await changeAttempt(server, owner, id, { action: 'answer', questionId: question.id,
        choiceIds: correct ? question.correctChoiceIds : ['choice-2'], response: '' });
      await changeAttempt(server, owner, id, { action: 'advance', questionId: question.id });
    }
    return id;
  }
  await finish(false, false);
  await finish(true, true);
  const improved = await finish(false, true);
  assert.deepEqual((await getWardScoreboard(server, owner, quizId, 0, 0, improved)).comparison,
    { accuracy: 0, points: null });
  await saveQuizQuestion(server, { owner, setId: studySet, quizId, questionId: base.id, revision: 0 },
    { ...questionEditFields(base), correctChoiceIds: ['choice-2'] });
  quiz.questions[0] = { ...base, correctChoiceIds: ['choice-2'] };
  const revised = await finish(false, true);
  assert.deepEqual((await getWardScoreboard(server, owner, quizId, 0, 0, revised)).comparison,
    { accuracy: null, points: null });
  quiz.questions = quiz.questions.slice(0, 2);
  await database.query('UPDATE quiz_generation_jobs SET quiz=$2 WHERE id=$1',
    [quizId, JSON.stringify(quiz)]);
  const transactional = { connect: async () => ({ query: server.query, release() {} }) };
  await changeQuizPublication(transactional, { owner, setId: studySet, quizId }, {
    action: 'publish', publicationId: null, revision: 1, displayName: 'Club',
    hasSharingPermission: true, hasRemovedIdentifiers: true,
  });
  const keys = publicPlayQuiz(quiz).questions;
  async function finishPublic(timed: boolean, correct: boolean, actorHash = 'comparison-player') {
    const identity = { quizId, actorHash, owner: null };
    await publicQuizPlay(transactional, identity, { type: 'start', timed });
    let result;
    for (const question of keys) {
      const wrong = question.choices.find(choice => !question.correctChoiceIds.includes(choice.id));
      assert.ok(wrong);
      await publicQuizPlay(transactional, identity, { type: 'change', input: { action: 'answer',
        questionId: question.id, choiceIds: correct ? question.correctChoiceIds : [wrong.id], response: '' } });
      result = await publicQuizPlay(transactional, identity, { type: 'change', input: {
        action: 'advance', questionId: question.id } });
    }
    return result;
  }
  await finishPublic(false, false);
  await finishPublic(true, true);
  await finishPublic(false, true, 'other-player');
  assert.deepEqual((await finishPublic(false, true))?.comparison, { accuracy: 0, points: 0 });
});

test('saves private quiz metadata as immutable revisions and pins attempts', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const previous = await startWard(server, owner, quizId, 0, false);
  const signIn = (user: string) => database.query(
    "select set_config('request.jwt.claim.sub', $1, false)", [user],
  );
  const edit = (revision: number, title: string, tags = ['cues']) => database.query<{ revision: number }>(
    'select public.save_quiz_details($1,$2,$3,$4,$5,$6,$7::text[]) as revision',
    [studySet, quizId, revision, title, 'Compare findings.', 'Assessment', tags],
  );

  await database.exec('set role authenticated');
  await signIn(stranger);
  await assert.rejects(edit(0, 'Someone else’s quiz'), { code: 'P0002' });
  await assert.rejects(database.query('select quiz from public.quiz_revisions'), { code: '42501' });
  await signIn(owner);
  await assert.rejects(edit(0, 'Duplicated tags', ['cues', 'CUES']), { code: '22023' });
  assert.equal((await edit(0, '  Updated assessment  ')).rows[0].revision, 1);
  await assert.rejects(edit(0, 'Stale edit'), { code: 'PT409' });
  assert.equal((await edit(1, 'Updated assessment')).rows[0].revision, 1);

  await database.exec('reset role');
  const { rows: revisions } = await database.query(`
    select revision, quiz->>'title' as title from public.quiz_revisions
    where quiz_id = $1 order by revision
  `, [quizId]);
  assert.deepEqual(revisions, [
    { revision: 0, title: 'First generated quiz' },
    { revision: 1, title: 'Updated assessment' },
  ]);

  // Set up a later playable revision to exercise both snapshots independently.
  await database.query(`
    update public.quiz_generation_jobs
    set quiz = jsonb_set(quiz, '{questions,0,prompt}', '"A revised question?"'::jsonb)
    where id = $1
  `, [quizId]);
  assert.equal((await getAttempt(server, owner, previous)).question.prompt, base.prompt);
  assert.equal((await getWardMap(server, owner, quizId)).title, 'Updated assessment');
  await database.query('delete from public.quiz_attempts where id = $1', [previous]);
  const current = await startWard(server, owner, quizId, 0, false);
  assert.equal((await getAttempt(server, owner, current)).question.prompt, 'A revised question?');
  const { rows } = await database.query('select quiz_revision from public.quiz_attempts where id=$1',
    [current]);
  assert.deepEqual(rows, [{ quiz_revision: 1 }]);
});

test('author and description updates preserve revisions and refresh public metadata', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const transactional = { connect: async () => ({ query: server.query, release() {} }) };
  const published = await changeQuizPublication(transactional, { owner, setId: studySet, quizId }, {
    action: 'publish', publicationId: null, revision: 0, displayName: 'Original author',
    hasSharingPermission: true, hasRemovedIdentifiers: true,
  });
  assert.ok(published);
  const prior = await startWard(server, owner, quizId, 0, false);
  await database.exec('SET ROLE authenticated');
  const signIn = (id: string) => database.query(
    "SELECT set_config('request.jwt.claim.sub', $1, false)", [id],
  );
  const save = (version: number, author = 'Updated author') => database.query<{
    result: { revision: number; metadataVersion: number };
  }>('SELECT public.save_quiz_creator_details($1,$2,0,$3,$4,$5,$6,$7,$8) AS result',
    [studySet, quizId, 'First generated quiz', 'Review https://example.test/private',
      '', [], author, version]);
  await signIn(stranger);
  await assert.rejects(save(0), { code: 'P0002' });
  await signIn(owner);
  await assert.rejects(save(0, 'user@example.test'), { code: '22023' });
  assert.deepEqual((await save(0)).rows[0].result, { revision: 0, metadataVersion: 1 });
  await assert.rejects(save(0), { code: 'PT409' });
  assert.deepEqual((await save(1)).rows[0].result, { revision: 0, metadataVersion: 1 });
  await database.exec('RESET ROLE');
  const publicRow = await database.query<{ result: { displayName: string; description: string } }>(
    'SELECT public.read_public_quiz($1) AS result', [quizId],
  );
  assert.equal(publicRow.rows[0].result.displayName, 'Updated author');
  assert.equal(publicRow.rows[0].result.description, 'Review [link removed]');
  assert.deepEqual((await database.query('SELECT revision FROM quiz_revisions')).rows, []);
  assert.equal((await getAttempt(server, owner, prior)).question.prompt, base.prompt);
  const active = await database.query<{ id: number }>(
    'SELECT id FROM quiz_publications WHERE withdrawn_at IS NULL',
  );
  assert.equal(active.rows[0].id, published.id);
});

test('publishes only approved quiz details and preserves private revisions', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const transactional = {
    connect: async () => ({ query: server.query, release() {} }),
  };
  const target = { owner, setId: studySet, quizId };
  const request = {
    action: 'publish', publicationId: null, revision: 0, displayName: 'Nursing Club',
    hasSharingPermission: true, hasRemovedIdentifiers: true,
  };
  const publish = quizPublicationActionSchema.parse(request);
  const readPublic = () => database.query<{ quiz: null | { title: string } }>(
    'SELECT public.read_public_quiz($1) AS quiz', [quizId],
  ).then(result => result.rows[0].quiz);
  const readOwnerStatus = () => database.query<{ publication: object | null }>(
    'SELECT public.read_own_quiz_publication($1,$2) AS publication', [studySet, quizId],
  ).then(result => result.rows[0].publication);

  const discover = (search = '', difficulty = '', topic = '', page = 1) =>
    database.query<{ results: { total: number; items: { title: string }[] } }>(
      'SELECT public.search_public_quizzes($1,$2,$3,$4) AS results',
      [search, difficulty, topic, page],
    ).then(result => result.rows[0].results);
  assert.equal(await readPublic(), null);
  assert.equal((await discover()).total, 0);
  assert.equal(quizPublicationActionSchema.safeParse({ ...request, hasSharingPermission: false })
    .success, false);
  assert.equal(quizPublicationActionSchema.safeParse({ ...request, hasRemovedIdentifiers: false })
    .success, false);
  assert.equal(quizPublicationActionSchema.safeParse({ ...request, displayName: 'user@example.test' })
    .success, false);
  await assert.rejects(changeQuizPublication(transactional, { ...target, owner: stranger }, publish),
    { status: 404 });
  const first = await changeQuizPublication(transactional, target, publish);
  assert.ok(first);

  await database.exec('SET ROLE anon');
  const listed = await readPublic();
  assert.deepEqual(publicQuizSchema.parse(listed), {
    title: 'First generated quiz', description: '', topic: '', tags: [],
    questionCount: 9, displayName: 'Nursing Club', difficulty: 'hard',
  });
  assert.equal((await discover('generated', 'hard')).total, 1);
  assert.equal((await discover('generated', 'easy')).total, 0);
  assert.equal((await discover('unrelated')).total, 0);
  assert.equal((await discover('', '', '', 2)).items.length, 0);
  await assert.rejects(discover('', '', '', 0), { code: '22023' });
  assert.deepEqual(Object.keys(listed ?? {}).sort(),
    ['description', 'difficulty', 'displayName', 'questionCount', 'tags', 'title', 'topic']);
  await assert.rejects(database.query('SELECT snapshot FROM public.quiz_publications'),
    { code: '42501' });
  await assert.rejects(readOwnerStatus(), { code: '42501' });

  await database.exec('SET ROLE authenticated');
  const signIn = (user: string) => database.query(
    "SELECT set_config('request.jwt.claim.sub', $1, false)", [user],
  );
  await signIn(stranger);
  assert.equal(await readOwnerStatus(), null);
  await signIn(owner);
  assert.deepEqual(await readOwnerStatus(), first);
  await database.query('SELECT public.save_quiz_details($1,$2,0,$3,$4,$5,$6::text[])',
    [studySet, quizId, 'Revised quiz title', 'Compare findings.', 'Assessment', ['cues']]);
  await database.exec('RESET ROLE');

  assert.equal((await readPublic())?.title, 'First generated quiz');
  await assert.rejects(changeQuizPublication(transactional, target,
    quizPublicationActionSchema.parse({ ...request, publicationId: first.id })), { status: 409 });
  const second = await changeQuizPublication(transactional, target,
    quizPublicationActionSchema.parse({ ...request, revision: 1, publicationId: first.id }));
  assert.ok(second);
  assert.notEqual(second.id, first.id);
  assert.equal((await readPublic())?.title, 'Revised quiz title');
  assert.equal((await discover('cues', 'hard', 'Assessment')).total, 1);
  assert.equal((await discover('generated')).total, 0);
  await assert.rejects(changeQuizPublication(transactional, target,
    { action: 'withdraw', publicationId: first.id }), { status: 409 });
  await changeQuizPublication(transactional, target, { action: 'withdraw', publicationId: second.id });
  await database.exec('SET ROLE anon');
  assert.equal(await readPublic(), null);
  assert.equal((await discover()).total, 0);
  await database.exec('RESET ROLE');

  const history = await database.query<{ snapshot: object }>(
    'SELECT snapshot FROM public.quiz_publications WHERE quiz_id = $1 ORDER BY id', [quizId],
  );
  assert.equal(history.rows.length, 2);
  for (const entry of history.rows) {
    assert.doesNotMatch(JSON.stringify(entry.snapshot), /Lecture notes|"citations"|"sourceId"/);
  }
  const playable = await startWard(server, owner, quizId, 0, false);
  assert.equal((await getAttempt(server, owner, playable)).question.prompt, base.prompt);
});

test('public play pins revisions, grades once, resumes privately, and stops on withdrawal',
  async context => {
    const { database, server, quiz } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const target = { owner, setId: studySet, quizId };
    const publish = { action: 'publish' as const, publicationId: null,
      revision: 0, displayName: 'Student club',
      hasSharingPermission: true as const, hasRemovedIdentifiers: true as const };
    const publication = await changeQuizPublication(transactional, target, publish);
    assert.ok(publication);
    const player = { quizId, actorHash: 'guest-one', owner: null };
    const open = await publicQuizPlay(transactional, player, { type: 'start', timed: false });
    assert.ok(open);
    assert.equal(open.feedback, null);
    assert.doesNotMatch(JSON.stringify(open),
      /correctChoiceIds|Lecture notes|sourceId|question-9/);
    assert.equal(await publicQuizPlay(transactional, { ...player, actorHash: 'other' },
      { type: 'read' }), null);
    const sanitized = publicPlayQuiz(quiz);
    assert.doesNotMatch(JSON.stringify(sanitized), /Lecture notes|sourceId/);
    const first = sanitized.questions[0];
    const action = { type: 'change' as const, input: { action: 'answer' as const,
      questionId: first.id, choiceIds: first.correctChoiceIds, response: '' } };
    const answered = await publicQuizPlay(transactional, player, action);
    assert.equal(answered?.feedback?.score, 100);
    const duplicate = await publicQuizPlay(transactional, player, action);
    assert.equal(duplicate?.accuracyPoints, 100);
    assert.equal((await publicQuizPlay(transactional, player, { type: 'read' }))?.id, open.id);

    await saveQuizQuestion(server, { ...target, questionId: base.id, revision: 0 },
      { ...questionEditFields(base), prompt: 'Updated public question?' });
    const updated = await changeQuizPublication(transactional, target,
      { ...publish, publicationId: publication.id, revision: 1 });
    assert.ok(updated);
    assert.equal((await publicQuizPlay(transactional, player, { type: 'read' }))
      ?.question.prompt, base.prompt);

    for (const question of sanitized.questions) {
      if (question.id !== first.id) {
        await publicQuizPlay(transactional, player, { type: 'change', input: {
          action: 'answer', questionId: question.id,
          choiceIds: question.correctChoiceIds,
          response: question.format === 'short_response' ? 'Practice response' : '',
        } });
      }
      await publicQuizPlay(transactional, player, { type: 'change', input: {
        action: 'advance', questionId: question.id,
      } });
    }
    const completed = await publicQuizPlay(transactional, player, { type: 'read' });
    assert.ok(completed?.completedAt);
    assert.equal(completed.score, 100);
    assert.equal(completed.completedReview?.length, quiz.questions.length);
    assert.ok(completed.completedReview?.every(item => item.feedback.citations.length === 0));
    assert.doesNotMatch(JSON.stringify(completed.completedReview), new RegExp(sourceId+'|Lecture notes'));

    const newRun = await publicQuizPlay(transactional, { ...player, owner, actorHash: 'account' },
      { type: 'start', timed: true });
    assert.equal(newRun?.question.prompt, 'Updated public question?');
    const expired = await publicQuizPlay(transactional, { ...player, actorHash: 'expired' },
      { type: 'start', timed: false });
    assert.ok(expired);
    await database.query("UPDATE public_quiz_runs SET expires_at = now() - interval '1 minute' WHERE id=$1",
      [expired.id]);
    assert.equal(await publicQuizPlay(transactional, { ...player, actorHash: 'expired' },
      { type: 'read' }), null);
    await changeQuizPublication(transactional, target, { action: 'withdraw', publicationId: updated.id });
    await assert.rejects(publicQuizPlay(transactional, player, { type: 'read' }), { status: 404 });
    await changeQuizPublication(transactional, target, { ...publish, revision: 1 });
    assert.equal(await publicQuizPlay(transactional, player, { type: 'read' }), null);
    await database.exec('SET ROLE anon');
    await assert.rejects(database.query('SELECT quiz FROM public.public_quiz_runs'), { code: '42501' });
  });

test('public likes are account-scoped, idempotent, rate limited, and hidden after withdrawal',
  async context => {
    const { database, server } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const target = { owner, setId: studySet, quizId };
    const publication = await changeQuizPublication(transactional, target, {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
      hasSharingPermission: true, hasRemovedIdentifiers: true,
    });
    assert.ok(publication);
    const read = () => database.query<{ likes: { count: number; hasLiked: boolean; canLike: boolean } }>(
      'SELECT public.read_quiz_likes($1) AS likes', [quizId],
    ).then(result => result.rows[0].likes);
    const like = (state: boolean) => database.query<{ likes: { count: number; hasLiked: boolean } }>(
      'SELECT public.set_quiz_like($1,$2) AS likes', [quizId, state],
    ).then(result => result.rows[0].likes);
    const signIn = (id: string) => database.query(
      "SELECT set_config('request.jwt.claim.sub', $1, false)", [id],
    );
    await database.exec('SET ROLE anon');
    assert.deepEqual(await read(), { count: 0, hasLiked: false, canLike: false });
    await assert.rejects(like(true), { code: '42501' });
    await assert.rejects(database.query('SELECT owner_id FROM public.quiz_likes'), { code: '42501' });
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    assert.deepEqual(await like(true), { count: 1, hasLiked: true, canLike: true });
    assert.equal((await like(true)).count, 1);
    await signIn(stranger);
    assert.deepEqual(await read(), { count: 1, hasLiked: false, canLike: true });
    assert.equal((await like(true)).count, 2);
    assert.equal((await like(false)).count, 1);
    assert.equal((await like(false)).count, 1);
    await database.exec('RESET ROLE');
    await database.query('UPDATE public.quiz_like_limits SET changes = 60 WHERE owner_id = $1',
      [stranger]);
    await database.exec('SET ROLE authenticated');
    await assert.rejects(like(true), { code: 'PT429' });
    assert.equal((await read()).count, 1);
    await database.exec('RESET ROLE');
    await changeQuizPublication(transactional, target, {
      action: 'withdraw', publicationId: publication.id,
    });
    await database.exec('SET ROLE authenticated');
    await assert.rejects(like(true), { code: 'P0002' });
    await assert.rejects(read(), { code: 'P0002' });
  });

test('comments enforce authorship, paging, revision context, closure, and private access',
  async context => {
    const { database, server } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const target = { owner, setId: studySet, quizId };
    const publication = await changeQuizPublication(transactional, target, {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
      hasSharingPermission: true, hasRemovedIdentifiers: true,
    });
    assert.ok(publication);
    const commentId = randomUUID();
    const signIn = (id: string) => database.query(
      "SELECT set_config('request.jwt.claim.sub', $1, false)", [id],
    );
    const change = (action: string, id: string | null = commentId, version = 0,
      body = 'Review this clinical cue.') => database.query(
      'SELECT public.change_quiz_comment($1,$2,$3,$4,$5,$6)',
      [quizId, id, action, version, body, 'Comment author'],
    );
    const read = async (before?: { createdAt: string; id: string }) => {
      const result = await database.query<{ result: object }>(
        'SELECT public.read_quiz_comments($1,$2,$3) AS result',
        [quizId, before?.createdAt ?? null, before?.id ?? null],
      );
      return quizCommentsSchema.parse(result.rows[0].result);
    };

    await database.exec('SET ROLE anon');
    assert.equal((await read()).canPost, false);
    await assert.rejects(change('create'), { code: '42501' });
    await assert.rejects(database.query('SELECT owner_id FROM public.quiz_comments'),
      { code: '42501' });
    await database.exec('SET ROLE authenticated');
    await signIn(stranger);
    await change('create');
    await change('create');
    assert.equal((await read()).items.length, 1);
    assert.equal((await read()).items[0].publicationRevision, 1);
    assert.equal((await read()).items[0].canEdit, true);
    await signIn(owner);
    assert.equal((await read()).items[0].canEdit, false);
    await assert.rejects(change('edit'), { code: 'P0002' });
    await assert.rejects(change('delete'), { code: 'P0002' });
    await signIn(stranger);
    await assert.rejects(change('close', null), { code: '42501' });
    await change('edit', commentId, 0, '<script>still plain text</script>');
    await assert.rejects(change('edit', commentId, 0), { code: 'PT409' });
    assert.equal((await read()).items[0].version, 1);
    for (let index = 0; index < 13; index += 1) await change('create', randomUUID());
    const firstPage = await read();
    assert.equal(firstPage.items.length, 12);
    assert.ok(firstPage.nextCursor);
    const secondPage = await read(firstPage.nextCursor);
    assert.equal(secondPage.items.length, 2);
    assert.equal(secondPage.nextCursor, null);
    assert.equal(new Set([...firstPage.items, ...secondPage.items].map(item => item.id)).size, 14);
    await signIn(owner);
    await change('close', null);
    assert.equal((await read()).enabled, false);
    await signIn(stranger);
    await assert.rejects(change('create', randomUUID()), { code: 'PT409' });
    await assert.rejects(change('edit', commentId, 1), { code: 'PT409' });
    await change('delete', commentId, 1);
    await signIn(owner);
    await change('open', null);
    await database.exec('RESET ROLE');
    await database.query('UPDATE public.quiz_comment_limits SET changes=60 WHERE owner_id=$1',
      [stranger]);
    await database.exec('SET ROLE authenticated');
    await signIn(stranger);
    await assert.rejects(change('create', randomUUID()), { code: 'PT429' });
    await database.exec('RESET ROLE');
    await changeQuizPublication(transactional, target, { action: 'withdraw', publicationId: publication.id });
    await database.exec('SET ROLE anon');
    await assert.rejects(read(), { code: 'P0002' });
  });

test('leaderboards share completed scores with ties, separate modes, and fresh scoring revisions',
  async context => {
    const { database, server, quiz } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const target = { owner, setId: studySet, quizId };
    const publish = (publicationId: number | null, revision: number) =>
      changeQuizPublication(transactional, target, {
        action: 'publish', publicationId, revision, displayName: 'Quiz author',
        hasSharingPermission: true, hasRemovedIdentifiers: true,
      });
    const firstPublication = await publish(null, 0);
    assert.ok(firstPublication);
    const sanitized = publicPlayQuiz(quiz);
    async function complete(account: string, timed = false, incorrect = false) {
      const identity = { quizId, actorHash: account, owner: account };
      const run = await publicQuizPlay(transactional, identity, { type: 'start', timed });
      assert.ok(run);
      for (const [index, question] of sanitized.questions.entries()) {
        await publicQuizPlay(transactional, identity, { type: 'change', input: {
          action: 'answer', questionId: question.id,
          choiceIds: incorrect && index === 0 ? [question.choices[1].id] : question.correctChoiceIds,
          response: question.format === 'short_response' ? 'Practice' : '',
        } });
        await publicQuizPlay(transactional, identity, { type: 'change', input: {
          action: 'advance', questionId: question.id,
        } });
      }
      const completed = await publicQuizPlay(transactional, identity, { type: 'read' });
      assert.ok(completed?.completedAt);
      return completed;
    }
    const top = await complete(owner);
    const lower = await complete(owner, false, true);
    const tied = await complete(stranger);
    const timed = await complete(owner, true);
    const unfinished = await publicQuizPlay(transactional,
      { quizId, owner, actorHash: owner }, { type: 'start', timed: false });
    assert.ok(unfinished);
    const signIn = (id: string) => database.query(
      "SELECT set_config('request.jwt.claim.sub', $1, false)", [id],
    );
    const share = (runId: string, name = 'Player') => database.query(
      'SELECT public.share_quiz_score($1,$2,$3)', [quizId, runId, name],
    );
    const read = async (timedBoard = false) => {
      const result = await database.query<{ result: object }>(
        'SELECT public.read_public_leaderboard($1,$2,1) AS result', [quizId, timedBoard]);
      return leaderboardSchema.parse(result.rows[0].result);
    };
    await database.exec('SET ROLE anon');
    assert.deepEqual((await read()).entries, []);
    await assert.rejects(share(top.id), { code: '42501' });
    await assert.rejects(database.query('SELECT run_id FROM quiz_shared_scores'), { code: '42501' });
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    await assert.rejects(share(unfinished.id), { code: 'PT409' });
    await assert.rejects(share(tied.id), { code: 'PT409' });
    await share(top.id, 'First player');
    await share(top.id, 'First player');
    await share(lower.id, 'First player');
    assert.equal((await read()).entries.length, 1);
    assert.equal((await read()).entries[0].points, 700);
    await share(timed.id, 'First player');
    assert.equal((await read(true)).entries[0].points, timed.totalPoints);
    await signIn(stranger);
    await share(tied.id, 'Second player');
    assert.deepEqual((await read()).entries.map(entry => entry.rank), [1, 1]);
    await signIn(owner);
    await database.query('SELECT public.withdraw_quiz_score($1,false)', [quizId]);
    assert.equal((await read()).entries.length, 1);
    assert.equal((await read(true)).entries.length, 1);
    await share(top.id, 'First player');
    await database.exec('RESET ROLE');
    await saveQuizQuestion(server, { ...target, questionId: base.id, revision: 0 },
      { ...questionEditFields(base), rationale: 'Improved feedback.' });
    const feedbackPublication = await publish(firstPublication.id, 1);
    assert.ok(feedbackPublication);
    assert.equal((await read()).entries.length, 2);
    await saveQuizQuestion(server, { ...target, questionId: base.id, revision: 1 },
      { ...questionEditFields(base), prompt: 'Changed scored question?' });
    const changedPublication = await publish(feedbackPublication.id, 2);
    assert.ok(changedPublication);
    assert.equal((await read()).entries.length, 0);
    await saveQuizQuestion(server, { ...target, questionId: base.id, revision: 2 },
      questionEditFields(base));
    const revertedPublication = await publish(changedPublication.id, 3);
    assert.ok(revertedPublication);
    assert.equal((await read()).entries.length, 0);
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    await assert.rejects(share(top.id), { code: 'PT409' });
    await database.exec('RESET ROLE');
    await changeQuizPublication(transactional, target, {
      action: 'withdraw', publicationId: revertedPublication.id,
    });
    await database.exec('SET ROLE anon');
    await assert.rejects(read(), { code: 'P0002' });
  });

test('Featured counts distinct signed-in completions in rolling windows and breaks ties with likes',
  async context => {
    const { database, server, quiz } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const secondQuiz = randomUUID();
    const thirdQuiz = randomUUID();
    const thirdStudent = randomUUID();
    await database.query('INSERT INTO auth.users(id) VALUES ($1)', [thirdStudent]);
    for (const id of [secondQuiz, thirdQuiz]) {
      await database.query(
        "INSERT INTO quiz_generation_jobs(id,owner_id,study_set_id,difficulty,status,source_ids,"
          + "storage_tokens,quiz) SELECT $1,owner_id,study_set_id,difficulty,status,source_ids,"
          + "storage_tokens,quiz FROM quiz_generation_jobs WHERE id=$2", [id, quizId],
      );
    }
    const publications = new Map<string, number>();
    for (const id of [quizId, secondQuiz, thirdQuiz]) {
      const publication = await changeQuizPublication(transactional,
        { owner, setId: studySet, quizId: id }, {
          action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
          hasSharingPermission: true, hasRemovedIdentifiers: true,
        });
      assert.ok(publication);
      publications.set(id, publication.id);
    }
    const playable = publicPlayQuiz(quiz);
    const answers = playable.questions.map(question => ({
      questionId: question.id, choiceIds: question.correctChoiceIds, response: '',
      score: question.format === 'short_response' ? 0 : 100,
    }));
    async function record(id: string, account: string | null, days: number,
      completed = true, revoked = false) {
      await database.query(
        "INSERT INTO public_quiz_runs(id,quiz_id,publication_id,owner_id,actor_hash,quiz,timed,"
          + "cursor,answers,started_at,question_started_at,completed_at,revoked_at) "
          + "VALUES ($1,$2,$3,$4,$5,$6::jsonb,false,$7,$8::jsonb,"
          + "now()-make_interval(days=>$9)-interval '10 minutes',"
          + "now()-make_interval(days=>$9)-interval '1 minute',"
          + "CASE WHEN $10 THEN now()-make_interval(days=>$9) ELSE NULL END,"
          + "CASE WHEN $11 THEN now() ELSE NULL END)",
        [randomUUID(), id, publications.get(id) ?? null, account, randomUUID(),
          JSON.stringify(playable), playable.questions.length - 1, JSON.stringify(answers),
          days, completed, revoked],
      );
    }
    await record(quizId, owner, 1);
    await record(quizId, owner, 2);
    await record(quizId, stranger, 1);
    await record(secondQuiz, owner, 1);
    await record(secondQuiz, stranger, 1);
    for (const account of [owner, stranger, thirdStudent]) await record(thirdQuiz, account, 15);
    await record(secondQuiz, thirdStudent, 1, false);
    await record(secondQuiz, thirdStudent, 1, true, true);
    await record(quizId, thirdStudent, 40);
    await record(quizId, null, 1);
    await record(quizId, thirdStudent, -1);
    await database.query('INSERT INTO quiz_likes(quiz_id,owner_id) VALUES ($1,$2)',
      [secondQuiz, owner]);
    await database.query("INSERT INTO quiz_likes(quiz_id,owner_id,liked_at) VALUES ($1,$2,"
      + "now()-interval '40 days')", [quizId, owner]);

    const read = async (days: number) => {
      const result = await database.query<{ result: object }>(
        'SELECT public.read_featured_quizzes($1) AS result', [days]);
      return featuredQuizzesSchema.parse(result.rows[0].result);
    };
    await database.exec('SET ROLE anon');
    const weekly = await read(7);
    assert.deepEqual(weekly.map(item => item.id), [secondQuiz, quizId]);
    assert.deepEqual(weekly.map(item => [item.players, item.likes]), [[2, 1], [2, 1]]);
    const search = await database.query<{ result: { items: { id: string; likes: number }[] } }>(
      "SELECT public.search_public_quizzes('','','',1) AS result");
    assert.equal(search.rows[0].result.items.find(item => item.id === quizId)?.likes, 1);
    assert.equal(search.rows[0].result.items.find(item => item.id === thirdQuiz)?.likes, 0);
    assert.doesNotMatch(JSON.stringify(search.rows[0].result), /owner_id|actor_hash|sourceId/);
    assert.deepEqual(await read(7), weekly);
    const monthly = await read(30);
    assert.deepEqual(monthly.map(item => item.id), [thirdQuiz, secondQuiz, quizId]);
    assert.equal(monthly[0].players, 3);
    assert.doesNotMatch(JSON.stringify(monthly), /owner_id|actor_hash|answers|sourceId/);
    await assert.rejects(read(14), { code: '22023' });
    await database.exec('RESET ROLE');
    await database.query('DELETE FROM quiz_likes WHERE quiz_id=$1', [quizId]);
    assert.equal((await read(7)).find(item => item.id === quizId)?.likes, 0);
    await changeQuizPublication(transactional, { owner, setId: studySet, quizId: secondQuiz }, {
      action: 'withdraw', publicationId: publications.get(secondQuiz) ?? 0,
    });
    assert.deepEqual((await read(7)).map(item => item.id), [quizId]);
  });

test('reports stay private, prioritize privacy, and moderator takedowns block all public access',
  async context => {
    const { database, server } = await fixture();
    context.after(() => database.close());
    const transactional = { connect: async () => ({ query: server.query, release() {} }) };
    const target = { owner, setId: studySet, quizId };
    const publication = await changeQuizPublication(transactional, target, {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
      hasSharingPermission: true, hasRemovedIdentifiers: true,
    });
    assert.ok(publication);
    const run = await publicQuizPlay(transactional,
      { quizId, owner, actorHash: owner }, { type: 'start', timed: false });
    assert.ok(run);
    const ordinary = randomUUID();
    const urgent = randomUUID();
    const visitorHash = 'a'.repeat(64);
    const report = (id: string, category: string, comment: string | null = null) =>
      database.query('SELECT public.submit_public_quiz_report($1,$2,$3,$4,$5,$6,$7)',
        [id, quizId, comment, category, 'Please review this material.', visitorHash, stranger]);
    await report(ordinary, 'incorrect_content');
    await report(urgent, 'patient_privacy');
    await report(urgent, 'patient_privacy');
    const signIn = (id: string) => database.query(
      "SELECT set_config('request.jwt.claim.sub', $1, false)", [id],
    );
    const queue = async (status = 'open') => {
      const result = await database.query<{ data: object }>(
        'SELECT public.read_moderation_queue($1,1) AS data', [status]);
      return moderationQueueSchema.parse(result.rows[0].data);
    };
    const details = async (id: string) => {
      const result = await database.query<{ data: object }>(
        'SELECT public.read_moderation_report($1) AS data', [id]);
      return moderationReportSchema.parse(result.rows[0].data);
    };
    const resolve = (id: string, action: string) => database.query(
      'SELECT public.resolve_quiz_report($1,$2,$3)', [id, action, 'Reviewed the reported content.'],
    );
    await database.exec('SET ROLE anon');
    await assert.rejects(queue(), { code: '42501' });
    await assert.rejects(database.query('SELECT reporter_id FROM quiz_reports'), { code: '42501' });
    await assert.rejects(report(randomUUID(), 'other'), { code: '42501' });
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    await assert.rejects(queue(), { code: '42501' });
    await assert.rejects(resolve(urgent, 'take_down'), { code: '42501' });
    await assert.rejects(database.query('INSERT INTO quiz_moderators(user_id) VALUES ($1)', [owner]),
      { code: '42501' });
    await database.exec('RESET ROLE');
    await database.query('INSERT INTO quiz_moderators(user_id) VALUES ($1)', [owner]);
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    assert.deepEqual((await queue()).items.map(item => item.id), [urgent, ordinary]);
    assert.doesNotMatch(JSON.stringify(await queue()), /reporter_id|actor_hash/);
    const evidence = await details(urgent);
    assert.ok(evidence.evidence?.questions.length);
    await resolve(urgent, 'take_down');
    await resolve(urgent, 'take_down');
    assert.equal((await details(urgent)).events.length, 1);
    assert.equal((await details(urgent)).hasHold, true);
    assert.equal((await queue('resolved')).items.length, 1);
    const publicRead = await database.query<{ result: object | null }>(
      'SELECT public.read_public_quiz($1) AS result', [quizId]);
    assert.equal(publicRead.rows[0].result, null);
    await assert.rejects(database.query('SELECT public.read_public_leaderboard($1)', [quizId]),
      { code: 'P0002' });
    await assert.rejects(database.query('SELECT public.read_quiz_comments($1)', [quizId]),
      { code: 'P0002' });
    await database.exec('RESET ROLE');
    await assert.rejects(publicQuizPlay(transactional,
      { quizId, owner, actorHash: owner }, { type: 'read' }), { status: 404 });
    await assert.rejects(changeQuizPublication(transactional, target, {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
      hasSharingPermission: true, hasRemovedIdentifiers: true,
    }), { status: 403 });
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    await resolve(urgent, 'release_hold');
    assert.equal((await details(urgent)).hasHold, false);
    assert.equal((await details(urgent)).events.length, 2);
    await resolve(ordinary, 'dismiss');
    assert.equal((await queue()).items.length, 0);
    await database.exec('RESET ROLE');
    const republished = await changeQuizPublication(transactional, target, {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Student club',
      hasSharingPermission: true, hasRemovedIdentifiers: true,
    });
    assert.ok(republished);
    const comment = randomUUID();
    await database.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [stranger]);
    await database.query('SELECT public.change_quiz_comment($1,$2,$3,0,$4,$5)',
      [quizId, comment, 'create', 'A reported comment.', 'Student']);
    const commentReport = randomUUID();
    await report(commentReport, 'harassment', comment);
    await database.exec('SET ROLE authenticated');
    await signIn(owner);
    await resolve(commentReport, 'remove_comment');
    assert.equal((await details(commentReport)).commentBody, 'A reported comment.');
    await database.exec('RESET ROLE');
    assert.equal((await database.query('SELECT id FROM quiz_comments WHERE id=$1', [comment]))
      .rows.length, 0);
    for (let index = 0; index < 17; index += 1) await report(randomUUID(), 'other');
    await assert.rejects(report(randomUUID(), 'other'), { code: 'PT429' });
  });

test('revises every format while preserving grouping, IDs, and evidence', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  const legacy = quiz.questions[5];
  const questions = [...sampleQuestions, legacy];
  await database.query('update quiz_generation_jobs set quiz = $2 where id = $1',
    [quizId, JSON.stringify({ ...quiz, questions })]);
  const edit = (questionId: string, revision: number, actor = owner) =>
    ({ owner: actor, setId: studySet, quizId, questionId, revision });
  const bowTie = sampleQuestions[3];
  const fields = questionEditFields(bowTie);
  await assert.rejects(saveQuizQuestion(server, edit(bowTie.id, 0, stranger), fields), { status: 404 });
  await assert.rejects(saveQuizQuestion(server, edit(bowTie.id, 0), {
    ...fields, correctChoiceIds: fields.correctChoiceIds.slice(0, -1),
  }), { status: 400 });
  const cloze = sampleQuestions[2];
  await assert.rejects(saveQuizQuestion(server, edit(cloze.id, 0), {
    ...questionEditFields(cloze), correctChoiceIds: ['assessment-0', 'assessment-1'],
  }), { status: 400 });
  const first = sampleQuestions[0];
  await assert.rejects(saveQuizQuestion(server, edit(first.id, 0), {
    ...questionEditFields(first), correctChoiceIds: ['assessment-1', 'assessment-0'],
  }), { status: 400 });
  const selectAll = sampleQuestions[1];
  await assert.rejects(saveQuizQuestion(server, edit(selectAll.id, 0), {
    ...questionEditFields(selectAll), correctChoiceIds: ['cues-0'],
  }), { status: 400 });
  await assert.rejects(saveQuizQuestion(server, edit(legacy.id, 0), {
    ...questionEditFields(legacy), correctChoiceIds: ['injected-key'],
  }), { status: 400 });

  for (const [revision, question] of questions.entries()) {
    const editable = questionEditFields(question);
    const updated = await saveQuizQuestion(server, edit(question.id, revision), {
      ...editable, tip: 'Revised tip.', rationale: 'Revised explanation.',
      choices: editable.choices.map(choice => ({ ...choice, text: choice.text + ' (reviewed)' })),
      rubric: editable.rubric.map(item => ({ ...item, criterion: 'Revised legacy criterion.' })),
      chart: editable.chart && { ...editable.chart, notes: 'Revised nurse notes.' },
    });
    assert.equal(updated.revision, revision + 1);
    assert.deepEqual(updated.question.citations, question.citations);
    assert.deepEqual(updated.question.caseStudy, question.caseStudy);
    assert.equal(updated.question.format, question.format);
    assert.equal(updated.question.id, question.id);
    const saved = questionEditFields(updated.question);
    assert.equal(saved.tip, 'Revised tip.');
    assert.equal(saved.rationale, 'Revised explanation.');
    assert.deepEqual(saved.choices.map(choice => choice.id),
      editable.choices.map(choice => choice.id));
    if (saved.chart) assert.equal(saved.chart.notes, 'Revised nurse notes.');
    if (saved.rubric.length) assert.equal(saved.rubric[0].criterion, 'Revised legacy criterion.');
    assert.equal((await saveQuizQuestion(server, edit(question.id, revision + 1), saved)).revision,
      revision + 1);
  }
  const { rows } = await database.query('select revision from quiz_revisions order by revision');
  assert.deepEqual(rows, Array.from({ length: questions.length + 1 }, (_, revision) => ({ revision })));
});

test('keeps the original key for an open attempt when a new answer key is saved', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  const previous = await startWard(server, owner, quizId, 0, false);
  const target = { owner, setId: studySet, quizId, questionId: base.id, revision: 0 };
  const fields = questionEditFields(base);
  const revisions = await Promise.allSettled([
    saveQuizQuestion(server, target, { ...fields, correctChoiceIds: ['choice-2'] }),
    saveQuizQuestion(server, target, { ...fields, correctChoiceIds: ['choice-2'] }),
  ]);
  const committed = revisions.filter(result => result.status === 'fulfilled');
  assert.equal(committed.length, 1);
  await assert.rejects(saveQuizQuestion(server, target, fields), { status: 409 });

  const answered = await changeAttempt(server, owner, previous, {
    action: 'answer', questionId: base.id, choiceIds: ['choice-1'], response: '',
  });
  assert.equal(answered.feedback?.score, 100);
  await changeAttempt(server, owner, previous, { action: 'advance', questionId: base.id });
  for (const question of quiz.questions.slice(1, 5)) {
    await changeAttempt(server, owner, previous, { action: 'answer', questionId: question.id,
      choiceIds: question.correctChoiceIds, response: '' });
    await changeAttempt(server, owner, previous, { action: 'advance', questionId: question.id });
  }
  const current = await startWard(server, owner, quizId, 0, false);
  assert.notEqual(current, previous);
  const replayed = await changeAttempt(server, owner, current, {
    action: 'answer', questionId: base.id, choiceIds: ['choice-1'], response: '',
  });
  assert.equal(replayed.feedback?.score, 0);
  assert.equal((await getAttempt(server, owner, previous)).score, 100);
});

test('plays a saved linked case in order and saves one partial grade per item', async context => {
  const { server, database, quiz } = await fixture();
  context.after(() => database.close());
  const questions = sampleQuestions.slice(2, 4).map(question => ({
    ...question,
    caseStudy: question.caseStudy && {
      id: question.caseStudy.id, title: question.caseStudy.title,
      assessment: question.caseStudy.assessment, notes: question.caseStudy.notes,
      position: question.caseStudy.position, update: question.caseStudy.update,
    },
  }));
  await database.query('update quiz_generation_jobs set quiz = $2 where id = $1',
    [quizId, JSON.stringify({ ...quiz, formatVersion: 2, questions })]);

  const id = await startWard(server, owner, quizId, 0, true);
  const first = await getAttempt(server, owner, id);
  assert.equal(first.question.format, 'cloze');
  assert.equal(first.feedback, null);
  assert.equal('correctChoiceIds' in first.question, false);
  assert.deepEqual(first.question.caseUpdates, []);
  await changeAttempt(server, owner, id, { action: 'pause', questionId: first.question.id });
  const paused = await getAttempt(server, owner, id);
  assert.equal(paused.isPaused, true);
  assert.deepEqual(paused.question, first.question);
  await changeAttempt(server, owner, id, { action: 'resume', questionId: first.question.id });
  await assert.rejects(changeAttempt(server, owner, id, {
    action: 'answer', questionId: first.question.id, choiceIds: ['assessment-0'], response: '',
  }), { status: 400 });

  const submit = () => changeAttempt(server, owner, id, {
    action: 'answer', questionId: first.question.id,
    choiceIds: ['assessment-0', 'reference-1'], response: '',
  });
  const submitted = await Promise.all([submit(), submit()]);
  for (const attempt of submitted) {
    assert.equal(attempt.feedback?.score, 50);
    assert.equal(attempt.feedback?.speedPoints, 0);
  }
  const second = await changeAttempt(server, owner, id, {
    action: 'advance', questionId: first.question.id,
  });
  assert.equal(second.question.format, 'bow_tie');
  assert.equal(second.question.caseUpdates?.length, 1);
  const saved = await getAttempt(server, owner, id);
  assert.deepEqual(saved.question, second.question);
  await changeAttempt(server, owner, id, {
    action: 'answer', questionId: saved.question.id, choiceIds: questions[1].correctChoiceIds,
    response: '',
  });
  const completed = await changeAttempt(server, owner, id, {
    action: 'advance', questionId: saved.question.id,
  });
  assert.equal(completed.score, 75);
  assert.deepEqual(completed.partialCredit, [{ id: questions[0].id,
    prompt: 'Check Blank 1 and compare it with Blank 2.', score: 50,
    breakdown: submitted[0].feedback?.breakdown }]);
  assert.deepEqual(submitted[0].feedback?.breakdown, {
    type: 'groups',
    groups: [
      { id: 'assessment', label: 'Blank 1', submitted: ['Oxygen saturation'],
        correct: ['Oxygen saturation'], earned: 1, possible: 1 },
      { id: 'reference', label: 'Blank 2', submitted: ['Room assignment'],
        correct: ['Baseline findings'], earned: 0, possible: 1 },
    ],
  });
  const plan = await readStudyPlan(server, owner, studySet, '2026-12-01');
  assert.deepEqual(plan.topics, [{ label: 'Priority assessment', practiced: 2,
    correct: 1.5, partiallyCorrect: 1 }]);
});

test('shows the current source title in saved feedback and falls back to the saved title',
  async context => {
    const { database, server } = await fixture();
    context.after(() => database.close());
    await database.query(`
      insert into study_sources (id,study_set_id,owner_id,title,kind)
      values ($1,$2,$3,'Current lecture title','text')
    `, [sourceId, studySet, owner]);
    const attemptId = await startWard(server, owner, quizId, 0, false);
    const submitted = await changeAttempt(server, owner, attemptId, {
      action: 'answer', questionId: base.id, choiceIds: ['choice-1'], response: '',
    });
    const citation = base.citations[0];
    assert.deepEqual(submitted.feedback?.citations, [
      { ...citation, sourceTitle: 'Current lecture title' },
    ]);

    await database.query('update study_sources set title = $2 where id = $1',
      [sourceId, 'Renamed after answering']);
    const resumed = await getAttempt(server, owner, attemptId);
    assert.deepEqual(resumed.feedback?.citations, [
      { ...citation, sourceTitle: 'Renamed after answering' },
    ]);
    await database.query('delete from study_sources where id = $1', [sourceId]);
    assert.deepEqual((await getAttempt(server, owner, attemptId)).feedback?.citations, [citation]);
  });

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
  assert.equal(result.completedReview?.length, 2);
  assert.ok(result.completedReview?.every(item => item.feedback.isReview));
  assert.equal(result.completedReview?.[0].feedback.response, 'Explain the symptom.');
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
  assert.equal(completed.completedReview?.[0].feedback.score, 60);
  assert.equal(completed.completedReview?.[0].feedback.previousGrade?.[0].earned, 60);
  assert.equal(completed.completedReview?.[0].feedback.isReview, false);
});


test('untimed attempts keep accuracy and choice ordering across reloads', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const id = await startWard(server, owner, quizId, 0, false);
  const attempt = await getAttempt(server, owner, id);
  assert.equal(attempt.questionElapsedMs, null);
  assert.equal(attempt.usesSpeedPoints, false);
  assert.deepEqual((await getAttempt(server, owner, id)).question.choices, attempt.question.choices);
  const saved = await changeAttempt(server, owner, id, {
    action: 'answer', questionId: 'question-1', choiceIds: ['choice-1'], response: '',
  });
  assert.equal(saved.feedback?.score, 100);
  assert.equal(saved.feedback?.speedPoints, 0);
});

test('highlights are source-checked and private', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const excerpt = 'new findings';
  await changeQuizHighlight(server, owner, quizId, 'question-1', excerpt, false);
  await changeQuizHighlight(server, owner, quizId, 'question-1', excerpt, false);
  await assert.rejects(changeQuizHighlight(server, owner, quizId, 'question-1', 'invented', false),
    { status: 422 });
  await assert.rejects(changeQuizHighlight(server, stranger, quizId, 'question-1', excerpt, false),
    { status: 422 });
  assert.deepEqual(await readQuizHighlights(server, stranger, quizId), []);
  await changeQuizHighlight(server, stranger, quizId, 'question-1', excerpt, true);
  assert.deepEqual(await readQuizHighlights(server, owner, quizId),
    [{ questionId: 'question-1', excerpt }]);
  await changeQuizHighlight(server, owner, quizId, 'question-1', excerpt, true);
  assert.deepEqual(await readQuizHighlights(server, owner, quizId), []);
});

test('recent outcomes drive an owner-scoped plan and two types of practice', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const pool = {
    connect: async () => ({ query: server.query, release() {} }),
  };
  await updateExamDate(server, owner, studySet, '2026-12-10');
  await assert.rejects(updateExamDate(server, stranger, studySet, null), { status: 404 });
  await assert.rejects(readStudyPlan(server, stranger, studySet, '2026-12-01'), { status: 404 });
  let plan = await readStudyPlan(server, owner, studySet, '2026-12-01');
  assert.equal(plan.tasks[0].title, 'Complete your first practice ward');

  const ward = await startWard(server, owner, quizId, 0, false);
  for (let index = 0; index < 5; index += 1) {
    const current = await getAttempt(server, owner, ward);
    const choices = index === 0 ? ['choice-2'] : index === 1
      ? ['choice-1', 'choice-3'] : ['choice-1'];
    await changeAttempt(server, owner, ward, {
      action: 'answer', questionId: current.question.id, choiceIds: choices, response: '',
    });
    await changeAttempt(server, owner, ward, { action: 'advance', questionId: current.question.id });
  }
  plan = await readStudyPlan(server, owner, studySet, '2026-12-01');
  assert.deepEqual(plan.topics, [{ label: 'Assessment', practiced: 5, correct: 4 }]);
  assert.deepEqual(plan.skills, [{ label: 'Recognize cues', practiced: 5, correct: 4 }]);
  assert.equal(plan.tasks[0].title, 'Practice Assessment');
  assert.equal(plan.tasks[0].date, '2026-12-01');
  assert.equal(plan.tasks[0].quizId, quizId);
  assert.equal((await getWardMap(server, owner, quizId)).hasMisses, true);

  await assert.rejects(createPracticeQuiz(pool, stranger, quizId, randomUUID(), 'missed'),
    { status: 404 });
  const requestId = randomUUID();
  const drill = await createPracticeQuiz(pool, owner, quizId, requestId, 'missed');
  assert.equal(drill.queued, false);
  assert.equal((await createPracticeQuiz(pool, owner, quizId, requestId, 'missed')).id, drill.id);
  const play = await startWard(server, owner, drill.id, 0, false);
  assert.equal((await getAttempt(server, owner, play)).question.id, 'question-1');
  for (let count = 0; count < 2; count += 1) {
    const current = await getAttempt(server, owner, play);
    const choices = current.question.format === 'select_all'
      ? ['choice-1', 'choice-3'] : ['choice-1'];
    await changeAttempt(server, owner, play, {
      action: 'answer', questionId: current.question.id, choiceIds: choices, response: '',
    });
    await changeAttempt(server, owner, play, { action: 'advance', questionId: current.question.id });
  }
  const refreshed = await readStudyPlan(server, owner, studySet, '2026-12-01');
  assert.deepEqual(refreshed.topics, [{ label: 'Assessment', practiced: 5, correct: 5 }]);
  assert.equal(refreshed.tasks[0].title, 'Keep your recall active');

  await database.query(`
    INSERT INTO study_sources(id,study_set_id,owner_id,title,kind)
    VALUES($1,$2,$3,'Lecture notes','text')
  `, [sourceId, studySet, owner]);
  await database.query(`
    INSERT INTO study_source_sections(source_id,owner_id,position,label,body,status)
    VALUES($1,$2,1,'Notes','Assess new findings promptly. Compare current with baseline.','ready')
  `, [sourceId, owner]);
  const rematch = await createPracticeQuiz(pool, owner, quizId, randomUUID(), 'rematch');
  assert.equal(rematch.queued, true);
  const generate = async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({
      title: 'Assessment scenarios',
      questions: ['Which cue warrants assessment?', 'What matters in a change from baseline?',
        'Which finding should the learner document first?'].map(prompt => ({
          prompt, originalPrompt: null, originalOrder: null, format: 'multiple_choice',
          topic: 'Assessment', skill: 'Recognize cues', choices: ['New finding', 'Lunch menu'],
          correctChoices: [1], rubric: [], rationale: 'Assess new findings promptly.',
          tip: 'Check what changed.',
          citations: [{ sourceId, position: 1, evidenceType: 'quote',
            evidence: 'Assess new findings promptly.' }],
        })),
    }) }] } }],
  });
  assert.equal(await processNextQuiz({
    database: server, apiKey: 'fixture', model: 'test', fetcher: generate,
    target: { id: rematch.id, ownerId: owner, setId: studySet },
  }), true);
  const { rows: [saved] } = await database.query<{ quiz: IGeneratedQuiz }>(
    'SELECT quiz FROM public.quiz_generation_jobs WHERE id=$1', [rematch.id],
  );
  assert.deepEqual(saved.quiz.questions.map(question => question.prompt),
    ['What matters in a change from baseline?', 'Which finding should the learner document first?']);
});


test('a paused timer stays stopped across reloads and can be resumed', async context => {
  const { database, server } = await fixture();
  context.after(() => database.close());
  const id = await startWard(server, owner, quizId, 0, true);
  const current = await getAttempt(server, owner, id);
  const questionId = current.question.id;
  const paused = await changeAttempt(server, owner, id, { action: 'pause', questionId });
  assert.equal(paused.isPaused, true);
  assert.equal((await getAttempt(server, owner, id)).questionElapsedMs, paused.questionElapsedMs);
  await assert.rejects(changeAttempt(server, owner, id, {
    action: 'answer', questionId, choiceIds: ['choice-1'], response: '',
  }), { status: 409 });
  const resumed = await changeAttempt(server, owner, id, { action: 'resume', questionId });
  assert.equal(resumed.isPaused, false);
  assert.equal((await changeAttempt(server, owner, id, {
    action: 'answer', questionId, choiceIds: ['choice-1'], response: '',
  })).feedback?.score, 100);
});

test('progress history reads the full UTC window and separates revisions, ranges, timing, and rules', async context => {
  const { database, quiz, server } = await fixture();
  context.after(() => database.close());
  const id = await startWard(server, owner, quizId, 0, true);
  let attempt = await getAttempt(server, owner, id);
  while (!attempt.completedAt) {
    const question = quiz.questions.find(item => item.id === attempt.question.id);
    assert.ok(question);
    await changeAttempt(server, owner, id, { action: 'answer', questionId: question.id,
      choiceIds: question.correctChoiceIds, response: '' });
    attempt = await changeAttempt(server, owner, id, { action: 'advance', questionId: question.id });
  }
  const now = new Date('2030-06-15T12:00:00Z');
  const day = 86_400_000;
  await database.query('UPDATE quiz_attempts SET completed_at=$2 WHERE id=$1',
    [id, new Date(now.getTime() - 3_600_000)]);
  async function copy(completed: Date, timed = true, rules = 1, start = 0, isScored = true) {
    const nextId = randomUUID();
    await database.query(`
      INSERT INTO quiz_attempts (id,quiz_id,owner_id,ward_index,question_start,question_count,
        cursor,timed,answers,score,completed_at,scoring_version,points_total)
      SELECT $1,quiz_id,owner_id,ward_index,$5,question_count,cursor,$3,answers,
        CASE WHEN $6 THEN score ELSE NULL END,$2,$4::smallint,
        CASE WHEN $4::smallint=0 OR NOT $6 THEN NULL ELSE points_total END
      FROM quiz_attempts WHERE id=$7
    `, [nextId, completed, timed, rules, start, isScored, id]);
    return nextId;
  }
  for (let index = 1; index <= 12; index++) await copy(new Date(now.getTime() - index * day));
  await copy(new Date(now.getTime() - 30 * day));
  await copy(new Date(now.getTime() - 30 * day - 1));
  await copy(new Date(now.getTime() - 91 * day));
  await copy(new Date(now.getTime() + 1));
  await copy(new Date(now.getTime() - 2_000), true, 1, 0, false);
  await startWard(server, owner, quizId, 0, true);
  const thirty = await readProgressHistory(server, owner, studySet, { days: 30 }, now);
  assert.equal(thirty.selectedQuizId, quizId);
  assert.equal(thirty.cohorts.length, 1);
  assert.equal(thirty.cohorts[0].results.length, 14);
  assert.equal(thirty.cohorts[0].results[0].completedAt, thirty.from);
  assert.equal(thirty.cohorts[0].results.at(-1)?.id, id);
  assert.equal((await readProgressHistory(server, owner, studySet, { days: 7 }, now))
    .cohorts[0].results.length, 8);
  assert.equal((await readProgressHistory(server, owner, studySet, { days: 90 }, now))
    .cohorts[0].results.length, 15);
  await copy(new Date(now.getTime() - 1_000), false);
  await copy(new Date(now.getTime() - 1_000), true, 0);
  await copy(new Date(now.getTime() - 1_000), true, 1, 1);
  await database.query('INSERT INTO quiz_revisions (quiz_id,revision,quiz) SELECT id,0,quiz FROM quiz_generation_jobs WHERE id=$1', [quizId]);
  await database.query('UPDATE quiz_generation_jobs SET current_revision=1 WHERE id=$1', [quizId]);
  await copy(new Date(now.getTime() - 1_000));
  const separated = await readProgressHistory(server, owner, studySet, { days: 30 }, now);
  assert.equal(separated.quizzes[0].currentRevision, 1);
  assert.equal(separated.cohorts.length, 5);
  assert.equal(separated.cohorts.find(item => item.key === '0:0:5:1:1')?.results.length, 14);
  assert.equal(separated.cohorts.find(item => item.scoringVersion === 0)?.results[0].points, null);
  await assert.rejects(readProgressHistory(server, stranger, studySet, { days: 30 }, now),
    /Study set not found/);
  await assert.rejects(readProgressHistory(server, owner, studySet, { days: 30, quizId: randomUUID() }, now),
    /Quiz not found in this study set/);
  assert.equal(historyFiltersSchema.safeParse({ days: 14 }).success, false);
});


test('overview resumes the exact unfinished ward without exposing marks or mutating study state', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  const id = await startWard(server, owner, quizId, 0, false);
  await changeAttempt(server, owner, id, { action: 'answer', questionId: base.id,
    choiceIds: ['choice-1'], response: '' });
  const before = (await database.query('SELECT * FROM quiz_attempts')).rows;
  const overview = await readStudyOverview(server, owner, studySet);
  assert.equal(overview.resume?.id, id);
  assert.equal(overview.resume?.quizId, quizId);
  assert.equal(overview.resume?.answeredQuestions, 1);
  assert.equal(overview.resume?.questionCount, 5);
  assert.equal(overview.resume?.revision, 0);
  assert.deepEqual(overview.readyQuiz, { id: quizId, title: quiz.title });
  assert.equal(overview.recent[0].kind, 'quiz');
  for (let index = 0; index < 6; index++) {
    await database.query(`INSERT INTO quiz_generation_jobs
      (id,owner_id,study_set_id,difficulty,status,source_ids,storage_tokens,quiz,created_at)
      VALUES($1,$2,$3,'easy','completed',$4,'{}',$5,now()+($6::int * interval '1 minute'))`,
      [randomUUID(),owner,studySet,[sourceId],JSON.stringify({ ...quiz, title: 'New quiz '+index }), index+1]);
  }
  const updated = await readStudyOverview(server, owner, studySet);
  assert.equal(updated.resume?.id, id);
  assert.equal(updated.readyQuiz?.title, 'New quiz 5');
  assert.equal(updated.recent.length, 5);
  assert.equal(updated.recent[0].title, 'New quiz 5');
  assert.doesNotMatch(JSON.stringify(overview), /rationale|correctChoiceIds|accuracyPoints|speedPoints|feedback/);
  assert.deepEqual((await database.query('SELECT * FROM quiz_attempts')).rows, before);
  await assert.rejects(readStudyOverview(server, stranger, studySet), /not found/);
  await assert.rejects(readStudyOverview(server, owner, randomUUID()), /not found/);
  const other = randomUUID();
  await database.query('INSERT INTO study_sets(id,owner_id,title) VALUES($1,$2,$3)', [other, owner, 'Other']);
  const empty = await readStudyOverview(server, owner, other);
  assert.deepEqual(empty, { hasMaterials: false, resume: null, dueDecks: [], readyQuiz: null, recent: [] });
});


test('completed review includes all five saved answers, respects ownership, and preserves the pinned revision', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  await database.query(`INSERT INTO study_sources(id,study_set_id,owner_id,title,kind)
    VALUES($1,$2,$3,'Current course notes','text')`, [sourceId,studySet,owner]);
  const id = await startWard(server, owner, quizId, 0, false);
  const questions = quiz.questions.slice(0, 5);
  assert.equal((await getAttempt(server, owner, id)).completedReview, undefined);
  let completed: IAttemptView | undefined;
  for (const [position, question] of questions.entries()) {
    const submitted = await changeAttempt(server, owner, id, { action: 'answer',
      questionId: question.id, choiceIds: position === 1 ? ['choice-1'] : question.correctChoiceIds,
      response: '' });
    assert.equal(submitted.completedReview, undefined);
    completed = await changeAttempt(server, owner, id, { action: 'advance', questionId: question.id });
  }
  assert.ok(completed?.completedAt);
  assert.equal(completed.score, 80);
  assert.equal(completed.completedReview?.length, 5);
  assert.equal(completed.partialCredit?.length, 1);
  assert.deepEqual(completed.completedReview?.map(item => item.position), [1,2,3,4,5]);
  assert.deepEqual(completed.completedReview?.map(item => item.question.id), questions.map(item => item.id));
  assert.deepEqual(completed.completedReview?.map(item => item.feedback.score), [100,0,100,100,100]);
  assert.equal(completed.completedReview?.[0].feedback.rationale, base.rationale);
  assert.equal(completed.completedReview?.[0].feedback.citations[0].sourceTitle, 'Current course notes');
  const before = (await database.query('SELECT * FROM quiz_attempts WHERE id=$1', [id])).rows;
  await saveQuizQuestion(server, { owner, setId: studySet, quizId, questionId: base.id, revision: 0 },
    { ...questionEditFields(base), correctChoiceIds: ['choice-2'], rationale: 'Revised rationale for a new quiz revision.' });
  await database.query('UPDATE study_sources SET title=$2 WHERE id=$1', [sourceId, 'Renamed course notes']);
  const resumed = await getAttempt(server, owner, id);
  assert.equal(resumed.score, 80);
  assert.equal(resumed.completedReview?.[0].feedback.score, 100);
  assert.deepEqual(resumed.completedReview?.[0].feedback.correctChoiceIds, ['choice-1']);
  assert.equal(resumed.completedReview?.[0].feedback.rationale, base.rationale);
  assert.equal(resumed.completedReview?.[0].feedback.citations[0].sourceTitle, 'Renamed course notes');
  assert.deepEqual((await getAttempt(server, owner, id)).completedReview, resumed.completedReview);
  assert.deepEqual((await database.query('SELECT * FROM quiz_attempts WHERE id=$1', [id])).rows, before);
  await assert.rejects(getAttempt(server, stranger, id), { status: 404 });
  await database.query('DELETE FROM study_sources WHERE id=$1', [sourceId]);
  assert.equal((await getAttempt(server, owner, id)).completedReview?.[0].feedback.citations[0].sourceTitle, base.citations[0].sourceTitle);
});


test('medication runs resume, pin revisions, preserve private access, publish safely, and retain missed practice', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  const medication = medicationQuestion();
  quiz.formatVersion = 2;
  quiz.questions = [medication, { ...medication, id: 'medication-2' }];
  await database.query('UPDATE quiz_generation_jobs SET quiz=$2 WHERE id=$1',
    [quizId, JSON.stringify(quiz)]);
  const id = await startWard(server, owner, quizId, 0, false);
  const initial = await getAttempt(server, owner, id);
  assert.equal(initial.question.format, 'medication');
  assert.doesNotMatch(JSON.stringify(initial), /correctChoiceIds|rationale|citations/);
  await assert.rejects(getAttempt(server, stranger, id), { status: 404 });
  await assert.rejects(changeAttempt(server, owner, id, { action: 'answer',
    questionId: medication.id, choiceIds: ['category-a'], response: '' }), { status: 400 });

  const fields = questionEditFields(medication);
  await saveQuizQuestion(server, { owner, setId: studySet, quizId,
    questionId: medication.id, revision: 0 }, { ...fields,
    correctChoiceIds: ['category-b', 'treatment-a'], medicationName: 'Edited course medication' });
  const answer = { action: 'answer' as const, questionId: medication.id,
    choiceIds: ['category-a', 'treatment-b'], response: '' };
  const partial = await changeAttempt(server, owner, id, answer);
  assert.equal(partial.feedback?.score, 50);
  assert.equal(partial.feedback?.speedPoints, 0);
  assert.equal(partial.feedback?.breakdown?.type, 'groups');
  assert.equal((await getAttempt(server, owner, id)).feedback?.score, 50);
  assert.equal((await changeAttempt(server, owner, id, answer)).accuracyPoints, 50);
  await changeAttempt(server, owner, id, { action: 'advance', questionId: medication.id });
  await changeAttempt(server, owner, id, { action: 'answer', questionId: 'medication-2',
    choiceIds: medication.correctChoiceIds, response: '' });
  const completed = await changeAttempt(server, owner, id,
    { action: 'advance', questionId: 'medication-2' });
  assert.equal(completed.score, 75);
  assert.equal(completed.completedReview?.length, 2);
  assert.deepEqual(completed.completedReview?.[0].feedback.correctChoiceIds, medication.correctChoiceIds);
  assert.equal(completed.completedReview?.[0].question.format, 'medication');
  const restored = await getAttempt(server, owner, id);
  assert.deepEqual(restored.completedReview, completed.completedReview);

  const transactional = { connect: async () => ({ query: server.query, release() {} }) };
  const practice = await createPracticeQuiz(transactional, owner, quizId, randomUUID(), 'missed');
  const { rows: [saved] } = await database.query<{ quiz: IGeneratedQuiz }>(
    'SELECT quiz FROM quiz_generation_jobs WHERE id=$1', [practice.id]);
  assert.ok(saved.quiz.questions.some(question => question.format === 'medication'));
  await changeQuizPublication(transactional, { owner, setId: studySet, quizId }, {
    action: 'publish', publicationId: null, revision: 1, displayName: 'Course club',
    hasSharingPermission: true, hasRemovedIdentifiers: true,
  });
  const identity = { quizId, actorHash: 'medication-player', owner: null };
  let publicView = await publicQuizPlay(transactional, identity, { type: 'start', timed: false });
  assert.ok(publicView);
  for (let index = 0; index < 2; index++) {
    const questionId = publicView.question.id;
    publicView = await publicQuizPlay(transactional, identity, { type: 'change', input: {
      action: 'answer', questionId,
      choiceIds: [index === 0 ? 'g1-c2' : 'g1-c1', 'g2-c1'], response: '',
    } });
    assert.equal(publicView?.feedback?.score, 100);
    publicView = await publicQuizPlay(transactional, identity,
      { type: 'change', input: { action: 'advance', questionId } });
    assert.ok(publicView);
  }
  assert.equal(publicView.completedReview?.length, 2);
  assert.doesNotMatch(JSON.stringify(publicView), /20000000-0000-4000-8000-000000000003|Course lecture/);
});


test('medication patient stages keep partial marks and keys hidden until the full case is submitted', async context => {
  const { database, server, quiz } = await fixture();
  context.after(() => database.close());
  const medication = medicationQuestion();
  quiz.formatVersion = 2;
  quiz.questions = [1, 2, 3].map(position => ({ ...medication, id: 'medication-stage-' + position,
    caseStudy: { id: 'medication-case', position, title: 'Fictional patient',
      assessment: 'Course-supported assessment.', notes: 'Teaching notes.', feedbackVersion: 1,
      diagnosisKind: 'medical_condition' } }));
  await database.query('UPDATE quiz_generation_jobs SET quiz=$2 WHERE id=$1', [quizId, JSON.stringify(quiz)]);
  const id = await startWard(server, owner, quizId, 0, false);
  for (const [index, question] of quiz.questions.entries()) {
    const answer = await changeAttempt(server, owner, id, { action: 'answer',
      questionId: question.id, choiceIds: ['category-a', 'treatment-b'], response: '' });
    if (index < 2) {
      assert.equal(answer.feedback, null);
      assert.equal(answer.accuracyPoints, 0);
      assert.doesNotMatch(JSON.stringify(answer), /correctChoiceIds|rationale|breakdown/);
    } else {
      assert.equal(answer.accuracyPoints, 150);
      assert.deepEqual(answer.caseReview?.map(item => item.feedback.score), [50, 50, 50]);
    }
    await changeAttempt(server, owner, id, { action: 'advance', questionId: question.id });
  }
});
