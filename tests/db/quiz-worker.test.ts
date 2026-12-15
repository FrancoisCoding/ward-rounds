import { extractNote } from '../../lib/server/source-extraction';
import { generateActivityBatch } from '../../lib/server/activity-generation';
import { inspectSourceText } from '../../lib/source-text';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { extractSlideDiagram } from '../../lib/server/slide-diagram';
import type { PGlite } from '@electric-sql/pglite';
import { testDatabase } from '../support/database-adapter';
import { createStudyDatabase } from '../support/study-database-fixture.mjs';
import { loadGenerationSources, processNextQuiz } from '../../lib/server/quiz-worker';
import { generateQuiz } from '../../lib/server/quiz-generation';
import { generatedQuizSchema, type IGeneratedQuiz } from '../../lib/quiz-contract';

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

function stub(payload: object) {
  return Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } }],
  });
}

function runWorker(database: PGlite, fetcher: typeof fetch,
  target?: Parameters<typeof processNextQuiz>[0]['target']) {
  return processNextQuiz({
    database: testDatabase(database),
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
    assert.match(providerSchema, /select_all/);
    assert.match(providerSchema, /bow_tie/);
    assert.doesNotMatch(providerSchema, /short_response/);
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
      }, { ...offer.questions[1], originalPrompt: null, originalOrder: null }],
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

test('recovers from provider errors and keeps verified questions alongside discarded drafts',
  async context => {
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
  quiz.questions[0].citations = [{ ...quiz.questions[0].citations[0],
    evidence: 'This phrase is absent from the notes.' }];
  const extra = { ...quiz.questions[1], originalPrompt: null, originalOrder: null,
    prompt: 'What should the nurse compare before interpreting the change?' };
  await runWorker(database, async () => stub({ ...quiz, questions: [...quiz.questions, extra] }));
  const { rows } = await database.query<{ status: string; attempts: number; quiz: IGeneratedQuiz }>(
    query, [id],
  );
  assert.equal(rows[0].status, 'completed');
  assert.equal(rows[0].attempts, 2);
  assert.equal(rows[0].quiz.questions.length, 2);
  assert.equal(rows[0].quiz.questions[0].prompt, firstPrompt);
  assert.deepEqual(rows[0].quiz.objectives[0].questionIds, ['question-1']);
  assert.match(rows[0].quiz.coverageNotes?.[0] ?? '', /could not be verified/);
});

test('easy keeps standalone items while medium and hard generate complete clinical cases', async () => {
  const raw = rawQuiz();
  const common = { ...raw.questions[0], originalPrompt: null, originalOrder: null,
    choices: [], correctChoices: [] };
  const sharedChart = {
    id: 'cues', title: 'Change from baseline', assessment: 'Reported new symptoms.',
    notes: 'Previous findings are documented.',
  };
  const cloze = { ...common, format: 'cloze', prompt: 'Compare the finding with [reference].',
    groups: [
      { label: 'Reference', choices: ['Baseline', 'Menu'], correctChoices: [1] },
      { label: 'Next step', choices: ['Assess changes', 'File routine papers'], correctChoices: [1] },
    ],
    caseStudy: { ...sharedChart, position: 1 },
  };
  const bowTie = { ...common, format: 'bow_tie', prompt: 'Choose the plan and measures.',
    assessment: 'New finding compared to prior assessment.', notes: 'The nurse documents the change.',
    groups: [
      { label: 'Concern', choices: ['Change', 'Routine'], correctChoices: [1] },
      { label: 'Actions', choices: ['Assess', 'Compare', 'Ignore'], correctChoices: [1, 2] },
      { label: 'Evaluations', choices: ['New findings', 'Baseline', 'Lunch'], correctChoices: [1, 2] },
    ],
    caseStudy: { ...sharedChart, position: 2, update: 'The baseline becomes available.' },
  };
  const payload = { ...raw, questions: [...raw.questions.map(item => ({
    ...item, originalPrompt: null, originalOrder: null,
  })),
    { ...cloze, prompt: 'Invalid answer', caseStudy: null,
      groups: [{ ...cloze.groups[0], correctChoices: [9] }, cloze.groups[1]] },
    { ...bowTie, prompt: 'Incomplete case', caseStudy: { ...sharedChart, id: 'unlinked' } },
  ], cases: [{ ...sharedChart, diagnosisKind: 'medical_condition', items: [
    cloze,
    { ...bowTie, update: 'The baseline becomes available.' },
    { ...raw.questions[0], originalPrompt: null, originalOrder: null,
      prompt: 'Which continued care should the nurse plan?' },
  ] }] };
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    const quiz = await generateQuiz({
      difficulty, apiKey: 'local-test-api-key', model: 'gemini-flash-latest',
      sources: [{ id: source, title: 'Lecture', sections: [{
        position: 1, label: 'Notes', body: evidence, status: 'ready',
      }] }],
      fetcher: async () => stub(payload),
    });
    assert.equal(generatedQuizSchema.safeParse(quiz).success, true);
    assert.equal(quiz.formatVersion, 2);
    const cases = quiz.questions.filter(item => item.caseStudy);
    assert.equal(cases.length, difficulty === 'easy' ? 0 : 3);
    if (difficulty !== 'easy') {
      assert.deepEqual(cases.map(item => item.format), ['cloze', 'bow_tie', 'multiple_choice']);
      assert.deepEqual(cases.map(item => item.caseStudy?.position), [1, 2, 3]);
      assert.ok(cases.every(item => item.caseStudy?.feedbackVersion === 1));
    }
    assert.match(quiz.coverageNotes?.join(' ') ?? '', /could not be verified/);
  }
});

test('targets 76 verified questions from 152 slides and fills short batches', async () => {
  const attempts = new Map<number, number>();
  const seen = new Set<number>();
  const quiz = await generateQuiz({
    sources: [{
      id: source, title: '152-slide lecture',
      sections: Array.from({ length: 152 }, (_, index) => ({
        position: index + 1, label: `Slide ${index + 1}`, body: evidence, status: 'ready',
      })),
    }],
    apiKey: 'test-key',
    model: 'gemini-flash-latest',
    difficulty: 'easy',
    fetcher: async (_url, init) => {
      const { contents } = JSON.parse(String(init?.body));
      const { sections } = JSON.parse(contents[0].parts[0].text);
      const head = sections[0].position;
      assert.ok(sections.length <= 20);
      sections.forEach((section: { position: number }) => seen.add(section.position));
      const attempt = (attempts.get(head) ?? 0) + 1;
      attempts.set(head, attempt);
      const instructions = contents[0].parts.at(-1).text;
      const target = Number(/Target: (\d+) distinct/.exec(instructions)?.[1]);
      assert.ok(target > 0);
      const draft = rawQuiz();
      const initialCount = head === 1 ? 0 : Math.max(1, target - 2);
      const count = attempt === 1 ? initialCount : target;
      if (attempt > 1) assert.match(instructions, /Fill gaps with new questions/);
      const value = Array.from({ length: count }, (_, index) => {
        const position = attempt === 1 || head === 1 ? head + index
          : sections.at(-1).position - index;
        return { ...draft.questions[0],
          prompt: `Which assessment is supported on slide ${position}?`,
          originalPrompt: null, originalOrder: null,
          citations: [{ sourceId: source, position, evidenceType: 'quote', evidence }] };
      });
      return stub({ ...draft,
        questions: value.length ? value : [{ malformed: true }],
        objectives: [], supplemental: [], sourceIssues: [],
      });
    },
  });
  assert.equal(seen.size, 152);
  assert.equal(attempts.size, 8);
  assert.ok([...attempts.values()].every(attempt => attempt === 2));
  assert.equal(quiz.questions.length, 76);
  assert.equal(quiz.questions[0].citations[0].label, 'Slide 1');
  assert.ok(quiz.questions.some(item => item.citations[0].position === 152));
  assert.equal(new Set(quiz.questions.map(item => item.id)).size, 76);
  assert.deepEqual(quiz.coverageNotes, ['No dropdown-cloze items could be verified.',
    'No bow-tie items could be verified.']);
});

test('a bounded follow-up fills a supported case and unsupported material keeps useful questions', async () => {
  const raw = rawQuiz();
  const standalone = raw.questions.map(item => ({ ...item, originalPrompt: null, originalOrder: null }));
  const options = { difficulty: 'medium' as const, apiKey: 'test', model: 'gemini-flash-latest',
    sources: [{ id: source, title: 'Course notes', sections: [
      { position: 1, label: 'Notes', body: evidence, status: 'ready' },
    ] }] };
  let calls = 0;
  const quiz = await generateQuiz({ ...options, fetcher: async (_url, init) => {
    calls++;
    if (calls === 1) return stub({ ...raw, questions: standalone });
    assert.match(String(init?.body), /Return one complete three-stage case/);
    return stub({ ...raw, questions: [], cases: [{
      title: 'Assessment case', assessment: 'Fictional patient reports a change.', notes: 'Compare cues.',
      diagnosisKind: 'nursing_diagnosis', items: ['Action', 'Diagnosis', 'Continued care'].map(prompt => ({
        ...standalone[0], prompt,
      })),
    }] });
  } });
  assert.equal(calls, 2);
  assert.equal(quiz.questions.length, 5);
  assert.equal(quiz.questions.filter(item => item.caseStudy?.feedbackVersion === 1).length, 3);
  const unsupported = await generateQuiz({ ...options,
    fetcher: async () => stub({ ...raw, questions: standalone }) });
  assert.equal(unsupported.questions.length, 2);
  assert.match(unsupported.coverageNotes?.join(' ') ?? '', /No complete three-stage patient case/);
});

test('requeues a failed quiz by ID using its original sources and difficulty', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const id = await enqueue(database);
  const retry = () => database.query<{ id: string }>(
    'select public.retry_quiz_generation($1, $2) as id', [studySet, id],
  );
  await database.exec('reset role');
  await runWorker(database, async () => stub({ title: 'Bad draft', questions: [] }));
  const query = 'select status, attempts, source_ids, difficulty from quiz_generation_jobs where id=$1';
  const readJob = async () => (await database.query<{
    status: string; attempts: number; source_ids: string[]; difficulty: string;
  }>(query, [id])).rows[0];
  assert.equal((await readJob()).status, 'queued');
  await database.query("update quiz_generation_jobs set status='failed', attempts=3 where id=$1",
    [id]);
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [stranger]);
  await assert.rejects(retry(), { code: 'P0002' });
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  await database.query('update study_sources set is_selected=false where id=$1', [source]);
  assert.equal((await retry()).rows[0].id, id);
  assert.equal((await retry()).rows[0].id, id);
  await database.exec('reset role');
  assert.deepEqual(await readJob(), {
    status: 'queued', attempts: 0, source_ids: [source], difficulty: 'easy',
  });
  await runWorker(database, async () => stub(rawQuiz()));
  assert.equal((await readJob()).status, 'completed');
});


test('finds a genuine raster diagram by source slide order and ignores external links', () => {
  const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8hoAAAAASUVORK5CYII=',
    'base64',
  );
  const deck = zipSync({
    'ppt/presentation.xml': strToU8('<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst>'
      + '<p:sldId r:id="rId2"/><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>'),
    'ppt/_rels/presentation.xml.rels': strToU8('<Relationships>'
      + '<Relationship Id="rId1" Target="slides/slide1.xml"/>'
      + '<Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>'),
    'ppt/slides/slide1.xml': strToU8('<p:sld xmlns:p="p"/>'),
    'ppt/slides/slide2.xml': strToU8('<p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r">'
      + '<a:blip r:embed="local"/><a:blip r:embed="external"/></p:sld>'),
    'ppt/slides/_rels/slide2.xml.rels': strToU8('<Relationships>'
      + '<Relationship Id="local" Target="../media/chart.png"/>'
      + '<Relationship Id="external" TargetMode="External" Target="https://example.test/1.png"/>'
      + '</Relationships>'),
    'ppt/media/chart.png': image,
  });
  const diagram = extractSlideDiagram(deck, 1, 0);
  assert.equal(diagram?.mime, 'image/png');
  assert.equal(diagram?.count, 1);
  assert.deepEqual(diagram && Buffer.from(diagram.bytes), image);
  assert.equal(extractSlideDiagram(deck, 2, 0), null);
});


test('source text recovers encoding artifacts and flags substituted glyphs without changing clinical symbols', () => {
  const legitimate = 'SpO₂ ≥ 92%; Na⁺ 135–145 mmol/L; μg; ↑ BP → assess. Café, Müller, São, Łódź, Αθήνα, 中文.';
  assert.deepEqual(inspectSourceText(legitimate), { text: legitimate, quality: 'readable' });
  assert.equal(inspectSourceText('Ângela and Ãngela').quality, 'readable');
  assert.deepEqual(inspectSourceText('CafÃ©, MÃ¼ller, 5 Âµg; assess â†’ act.'), {
    text: 'Café, Müller, 5 µg; assess → act.', quality: 'recovered',
  });
  const garbled = '0ĞƐƚƌƵĐƚŝŽŶ↑ŽĨ↑ƉĂƌŝĞƚĂů↑ĐĞůůƐ↑ї↑ achlorhydria, loss of intrinsic factor, pernicious anemia';
  assert.equal(inspectSourceText(garbled).quality, 'unreadable');
  assert.equal(inspectSourceText('Damage \ufffd in extraction').quality, 'unreadable');
  assert.equal(inspectSourceText('\ue001\ue002\ue003').quality, 'unreadable');
  assert.equal(inspectSourceText('Dose \u0007 missing').quality, 'unreadable');
  assert.equal(inspectSourceText('Clean text').text, 'Clean text');
  const recovered = inspectSourceText('CafÃƒÂ©');
  assert.equal(recovered.text, 'Café');
  assert.equal(inspectSourceText(recovered.text).quality, 'readable');
});


test('new generation skips garbled sections, reports their locators, and leaves stored material unchanged', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const id = await enqueue(database);
  await database.exec('reset role');
  const garbled = '0ĞƐƚƌƵĐƚŝŽŶ↑ŽĨ↑ƉĂƌŝĞƚĂů↑ĐĞůůƐ↑ї↑ achlorhydria';
  await database.query(`INSERT INTO study_source_sections
    (source_id,owner_id,position,label,body,status) VALUES
    ($1,$2,2,'Slide 2',$3,'ready'),($1,$2,3,'Slide 3',$4,'ready')`,
    [source,owner,garbled,'CafÃ© discussion: assess â†’ act.']);
  const before = (await database.query('SELECT * FROM study_source_sections ORDER BY position')).rows;
  const prepared = await loadGenerationSources(testDatabase(database), { source_ids: [source], owner_id: owner });
  assert.equal(prepared[0].sections[1].body, null);
  assert.equal(prepared[0].sections[1].status, 'unreadable');
  assert.equal(prepared[0].sections[2].body, 'Café discussion: assess → act.');
  await runWorker(database, async (_url, init) => {
    const prompt = String(init?.body);
    assert.doesNotMatch(prompt, /ĞƐƚƌ|achlorhydria|CafÃ©/);
    assert.match(prompt, /Café discussion/);
    return stub(rawQuiz());
  });
  const result = (await database.query<{ quiz: IGeneratedQuiz; status: string }>(
    'SELECT quiz,status FROM quiz_generation_jobs WHERE id=$1', [id])).rows[0];
  assert.equal(result.status, 'completed');
  assert.equal(result.quiz.questions.length, 2);
  assert.ok(result.quiz.sourceIssues.some(issue => issue.citation.position === 2
    && issue.citation.sourceId === source && /excluded/.test(issue.detail)));
  assert.ok(result.quiz.coverageNotes?.some(note => /reliable extracted text/.test(note)));
  assert.deepEqual((await database.query('SELECT * FROM study_source_sections ORDER BY position')).rows, before);
  await assert.rejects(loadGenerationSources(testDatabase(database), {
    source_ids: [source], owner_id: stranger,
  }), /unavailable/);
});

test('unrecoverable sources stop quiz and vocabulary generation before a provider call', async context => {
  const database = await fixture();
  context.after(() => database.close());
  const id = await enqueue(database);
  await database.exec('reset role');
  const garbled = '0ĞƐƚƌƵĐƚŝŽŶ↑ŽĨ↑ƉĂƌŝĞƚĂů↑ĐĞůůƐ';
  await database.query('UPDATE study_source_sections SET body=$1', [garbled]);
  await runWorker(database, async () => assert.fail('Unreadable text reached Gemini'));
  const result = (await database.query<{ status: string; error_message: string }>(
    'SELECT status,error_message FROM quiz_generation_jobs WHERE id=$1', [id])).rows[0];
  assert.equal(result.status, 'failed');
  assert.match(result.error_message, /Review flagged sections or add a transcript/);
  const sources = [{ id: source, title: 'Damaged extraction', sections: [
    { position: 1, label: 'Page 1', body: garbled, status: 'ready' },
  ] }];
  await assert.rejects(generateQuiz({ sources, difficulty: 'easy', model: 'test', apiKey: 'test',
    fetcher: async () => assert.fail('Unreadable text reached quiz generation'),
  }), /No readable source text/);
  await assert.rejects(generateActivityBatch({ sources, kind: 'vocabulary', difficulty: 'easy',
    excluded: [], target: 2, model: 'test', apiKey: 'test',
    fetcher: async () => assert.fail('Unreadable text reached vocabulary generation'),
  }), /No reliable source text/);
  const extracted = extractNote(garbled).sections[0];
  assert.equal(extracted.status, 'unreadable');
  assert.equal(extracted.body, garbled);
  assert.equal(extractNote('CafÃ© discussion').sections[0].body, 'CafÃ© discussion');
});
