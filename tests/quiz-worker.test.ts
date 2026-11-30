import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';
import { createStudyDatabase } from './study-database-fixture.mjs';
import { processNextQuiz } from '../lib/server/quiz-worker';
import type { IGeneratedQuiz } from '../lib/quiz-contract';

const owner = '10000000-0000-4000-8000-000000000001';
const stranger = '10000000-0000-4000-8000-000000000002';
const studySet = '20000000-0000-4000-8000-000000000001';
const source = '20000000-0000-4000-8000-000000000002';
const firstPrompt = 'Which cue should you assess first?';
const secondPrompt = 'Which note describes a change from baseline?';
const evidence = 'Assess changes from the documented baseline.';

async function fixture() {
  const database: PGlite = await createStudyDatabase(true);
  await database.query('insert into auth.users values ($1), ($2)', [owner, stranger]);
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await database.query('insert into study_sets (id, title) values ($1, $2)', [studySet, 'Exam']);
  await database.query(
    'select public.save_study_source($1, $2, $3, $4, null, $5::jsonb)',
    [source, studySet, 'Lecture notes', 'text', JSON.stringify([{
      position: 1, label: 'Notes', body: `${firstPrompt} ${secondPrompt} ${evidence}`,
      status: 'ready',
    }])],
  );
  return database;
}

async function enqueue(database: PGlite, requestId = randomUUID(), ids = [source], tokens = {}) {
  const result = await database.query<{ id: string }>(`
    select public.enqueue_quiz_generation($1, $2, $3, $4::uuid[], $5::jsonb) as id
  `, [requestId, studySet, 'easy', ids, JSON.stringify(tokens)]);
  return result.rows[0].id;
}

function rawQuiz() {
  const baseQuestion = {
    format: 'multiple_choice',
    topic: 'Assessment',
    skill: 'Recognizing cues',
    choices: ['A new change', 'A routine reminder'],
    correctChoices: [1],
    rubric: [],
    rationale: 'Compare the change against the documented baseline.',
    tip: 'Look for a change from the usual pattern.',
    citations: [{ sourceId: source, position: 1, evidenceType: 'quote', evidence }],
  };
  return {
    title: 'Assessment basics',
    questions: [
      { ...baseQuestion, prompt: secondPrompt, originalPrompt: secondPrompt, originalOrder: 1 },
      { ...baseQuestion, prompt: firstPrompt, originalPrompt: firstPrompt, originalOrder: 2 },
    ],
    objectives: [{
      title: 'Recognize changes', status: 'covered', detail: 'Practice baseline comparisons.',
      questionNumbers: [1, 2],
    }],
    sourceIssues: [],
    supplemental: [],
  };
}

function stub(payload: unknown) {
  return Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
  });
}

function runWorker(database: PGlite, fetcher: typeof fetch,
  target?: Parameters<typeof processNextQuiz>[0]['target']) {
  return processNextQuiz({
    database: database as unknown as Pick<Pool, 'query'>,
    apiKey: 'local-test-key',
    model: 'gemini-flash-latest',
    fetcher,
    target,
  });
}

test('queues once, persists ordered questions, and keeps jobs private', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const id = await enqueue(database);
  const alias = randomUUID();
  assert.equal(await enqueue(database, alias), id);
  await assert.rejects(database.query('select storage_tokens from quiz_generation_jobs'),
    { code: '42501' });
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [stranger]);
  assert.deepEqual((await database.query('select id from quiz_generation_jobs')).rows, []);

  await database.exec('reset role');
  let calls = 0;
  const provider: typeof fetch = async (url, init) => {
    calls += 1;
    assert.ok(String(url).endsWith('gemini-flash-latest:generateContent'));
    assert.ok(String(init?.body).includes('Lecture notes'));
    const { generationConfig } = JSON.parse(String(init?.body));
    const providerSchema = JSON.stringify(generationConfig.responseJsonSchema);
    assert.match(providerSchema, /"questions"/);
    assert.doesNotMatch(providerSchema, /"(maxItems|maximum|pattern|additionalProperties)":/);
    assert.doesNotMatch(providerSchema, /select_all|short_response/);
    const quiz = rawQuiz();
    return stub({ ...quiz, questions: [quiz.questions[0],
      { ...quiz.questions[1], originalOrder: null }] });
  };
  const workers = await Promise.all([runWorker(database, provider), runWorker(database, provider)]);
  assert.deepEqual(workers.sort(), [false, true]);
  assert.equal(calls, 1);
  const result = await database.query<{ status: string; quiz: IGeneratedQuiz }>(
    'select status, quiz from quiz_generation_jobs where id = $1', [id],
  );
  assert.equal(result.rows[0].status, 'completed');
  assert.deepEqual(result.rows[0].quiz.questions.map(item => item.prompt),
    [firstPrompt, secondPrompt]);
  assert.equal(result.rows[0].quiz.questions[0].citations[0].sourceTitle, 'Lecture notes');
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  assert.equal(await enqueue(database, alias), id);
});

test('uses extracted slide text and preserves its reference without reading the file',
  async context => {
    const database = await fixture();
    context.after(() => database.close());
    const deck = randomUUID();
    const slideText = 'The checklist starts with a comparison against baseline.';
    const storagePath = `${owner}/${deck}`;
    await database.query('select public.save_study_source($1, $2, $3, $4, $5, $6::jsonb)',
      [deck, studySet, 'Lecture deck', 'pptx', storagePath, JSON.stringify([
        { position: 1, label: 'Slide 1', body: slideText, status: 'ready' },
      ])]);
    const id = await enqueue(database, randomUUID(), [source, deck]);
    await database.exec('reset role');
    const offer = rawQuiz();
    const fixtureResult = {
      ...offer,
      questions: [{
        ...offer.questions[0], originalPrompt: null, originalOrder: null,
        citations: [{ sourceId: deck, position: 1, evidenceType: 'quote', evidence: slideText }],
      }],
      objectives: [],
    };
    let observed = false;
    await runWorker(database, async (url, init) => {
      const endpoint = new URL(String(url));
      assert.equal(endpoint.hostname, 'generativelanguage.googleapis.com');
      assert.ok(endpoint.pathname.endsWith(':generateContent'));
      const body = JSON.parse(String(init?.body));
      const parts: Record<string, string>[] = body.contents[0].parts;
      assert.ok(parts.every(part => Object.keys(part).length === 1 && typeof part.text === 'string'));
      assert.ok(parts.some(part => part.text.includes(slideText) && part.text.includes('Slide 1')));
      assert.ok(!String(init?.body).includes(storagePath));
      observed = true;
      return stub(fixtureResult);
    });
    assert.ok(observed);
    const result = await database.query<{ status: string; quiz: IGeneratedQuiz }>(
      'select status, quiz from quiz_generation_jobs where id = $1', [id],
    );
    assert.equal(result.rows[0].status, 'completed');
    assert.equal(result.rows[0].quiz.questions[0].citations[0].label, 'Slide 1');
  });

test('rejects generations with only image sources', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const image = randomUUID();
  await database.query('update study_sources set is_selected = false where id = $1', [source]);
  await database.query('select public.save_study_source($1, $2, $3, $4, $5, $6::jsonb)',
    [image, studySet, 'Photographed notes', 'image', `${owner}/${image}`, JSON.stringify([
      { position: 1, label: 'Image 1', body: null, status: 'needs_visual_read' },
    ])]);
  await assert.rejects(enqueue(database, randomUUID(), [image]), { code: '22000' });
});

test('scopes resume and cancellation to the owner and discards results after cancellation',
  async context => {
    const database = await fixture();
    context.after(() => database.close());
    const id = await enqueue(database);
    const manage = (action: string) => database.query(
      'select public.manage_quiz_generation($1, $2, $3)', [studySet, id, action],
    );
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [stranger]);
    await assert.rejects(manage('cancel'), { code: 'P0002' });
    await assert.rejects(manage('delete'), { code: 'P0002' });
    await database.exec('reset role');
    assert.equal(await runWorker(database, async () => assert.fail('Unexpected Gemini call'),
      { id, ownerId: stranger, setId: studySet }), false);

    const started = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<Response>();
    const worker = runWorker(database, async () => {
      started.resolve();
      return pending.promise;
    }, { id, ownerId: owner, setId: studySet });
    await started.promise;
    try {
      await database.exec('set role authenticated');
      await database.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
      await assert.rejects(manage('delete'), { code: '55000' });
      await manage('cancel');
      await manage('cancel');
      assert.notEqual(await enqueue(database), id);
    } finally {
      await database.exec('reset role');
      pending.resolve(stub(rawQuiz()));
      await worker;
    }
    const result = await database.query('select status, quiz from quiz_generation_jobs where id=$1',
      [id]);
    assert.deepEqual(result.rows, [{ status: 'cancelled', quiz: null }]);
    await database.exec('set role authenticated');
    await manage('delete');
    assert.deepEqual((await database.query('select id from quiz_generation_jobs where id=$1',
      [id])).rows, []);
    assert.deepEqual((await database.query('select job_id from quiz_generation_requests where job_id=$1',
      [id])).rows, []);
  });

test('retries temporary provider failures and rejects a fabricated citation', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const id = await enqueue(database);
  await database.exec('reset role');
  await runWorker(database, async () => new Response(null, { status: 503 }));
  const query = 'select status, attempts, quiz from quiz_generation_jobs where id = $1';
  assert.deepEqual((await database.query(query, [id])).rows,
    [{ status: 'queued', attempts: 1, quiz: null }]);

  await database.query('update quiz_generation_jobs set available_at = now() where id = $1', [id]);
  const quiz = rawQuiz();
  quiz.questions[0].citations[0].evidence = 'This phrase is absent from the notes.';
  await runWorker(database, async () => stub(quiz));
  assert.deepEqual((await database.query(query, [id])).rows,
    [{ status: 'failed', attempts: 2, quiz: null }]);
});
