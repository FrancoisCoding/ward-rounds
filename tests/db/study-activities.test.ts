import { readStudyOverview } from '../../lib/server/study-overview';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { z } from 'zod';
import { createStudyDatabase } from '../support/study-database-fixture.mjs';
import { testDatabase } from '../support/database-adapter';
import { activityTransaction, queueActivity, readActivity } from '../../lib/server/activity-store';
import { changeVocabularyReview, studyDay, vocabularyQueue } from '../../lib/server/vocabulary-review';
import {
  editVocabulary,
  exportVocabulary,
  insertVocabularyCards,
  previewVocabulary,
} from '../../lib/server/vocabulary-content';
import { noteCards } from '../../lib/study-activities';
import { unzipSync, strFromU8 } from 'fflate';
import { readStudyPlan } from '../../lib/server/study-progress';
import { drainActivity, processNextActivity } from '../../lib/server/activity-worker';
import { generateActivityBatch } from '../../lib/server/activity-generation';
import { changeScenario } from '../../lib/server/scenario-play';
import type { IQuizQuestion } from '../../lib/quiz-contract';
import { activityDetail } from '../../lib/server/activity-detail';

const owner = '10000000-0000-4000-8000-000000000001';
const stranger = '10000000-0000-4000-8000-000000000002';
const setId = '20000000-0000-4000-8000-000000000001';
const sourceId = '30000000-0000-4000-8000-000000000001';
const question: IQuizQuestion = {
  id: 'q1',
  format: 'multiple_choice',
  prompt: 'Which action?',
  originalPrompt: null,
  topic: 'Assessment',
  skill: 'Prioritize',
  choices: [
    { id: 'a', text: 'Assess' },
    { id: 'b', text: 'Ignore' },
  ],
  correctChoiceIds: ['a'],
  rubric: [],
  rationale: 'Assessment is the priority in these notes.',
  tip: 'Review the initial cues.',
  citations: [
    {
      sourceId,
      sourceTitle: 'Course notes',
      position: 1,
      label: 'Page 1',
      evidence: 'Assess first.',
    },
  ],
};

export async function activityFixture(kind: 'scenario' | 'vocabulary' = 'scenario') {
  const database = await createStudyDatabase(true, true);
  await database.query('INSERT INTO auth.users VALUES ($1),($2)', [owner, stranger]);
  await database.query('INSERT INTO study_sets(id,owner_id,title) VALUES($1,$2,$3)', [
    setId,
    owner,
    'Practice',
  ]);
  const id = randomUUID();
  const caseId = randomUUID();
  const payload =
    kind === 'scenario'
      ? {
          kind,
          coverage: [],
          cases: [
            {
              id: caseId,
              title: 'Fictional case',
              assessment: 'New findings.',
              notes: 'Fictional notes.',
              diagnosisKind: 'medical_condition',
              questions: [question, { ...question, id: 'q2' }, { ...question, id: 'q3' }],
            },
          ],
        }
      : { kind, coverage: [], notes: [] };
  await database.query(
    `INSERT INTO study_activities
    (id,owner_id,study_set_id,kind,source_ids,difficulty,variants,status,payload)
    VALUES($1,$2,$3,$4,'{}','easy',ARRAY['basic','reverse','cloze'],'completed',$5::jsonb)`,
    [id, owner, setId, kind, JSON.stringify(payload)],
  );
  const adapter = testDatabase(database);
  const transactional = {
    async connect() {
      return { ...adapter, release() {} };
    },
  };
  return { database, transactional, id, caseId, owner, stranger, setId, sourceId };
}

test('exam scenarios save and resume without revealing outcomes until the final stage', async () => {
  const f = await activityFixture();
  const attemptId = randomUUID();
  const change = (action: Parameters<typeof changeScenario>[3], user = owner) =>
    activityTransaction(f.transactional, user, async (connection) =>
      changeScenario(connection, user, await readActivity(connection, user, f.id), action),
    );
  try {
    let view = await change({
      action: 'start',
      caseId: f.caseId,
      timed: false,
      requestId: attemptId,
    });
    assert.equal(view.review, null);
    assert.equal(JSON.stringify(view).includes('correctChoiceIds'), false);
    await assert.rejects(change({ action: 'attempt', attemptId }, stranger), /not found/);
    view = await change({ action: 'answer', attemptId, position: 0, choices: ['b'] });
    assert.equal(view.cursor, 1);
    assert.equal(view.review, null);
    assert.equal(JSON.stringify(view).includes('rationale'), false);
    view = await change({ action: 'attempt', attemptId });
    assert.deepEqual(view.savedChoices, [['b']]);
    await assert.rejects(
      change({ action: 'answer', attemptId, position: 0, choices: ['a'] }),
      /locked/,
    );
    view = await change({ action: 'answer', attemptId, position: 1, choices: ['a'] });
    assert.equal(view.review, null);
    view = await change({ action: 'answer', attemptId, position: 2, choices: ['a'] });
    assert.equal(view.completed, true);
    assert.equal(view.review?.[0].accuracyPoints, 0);
    assert.equal(view.review?.[1].accuracyPoints, 100);
    view = await change({ action: 'answer', attemptId, position: 2, choices: ['a'] });
    assert.equal(view.review?.length, 3);
    const plan = await readStudyPlan(testDatabase(f.database), owner, setId, '2026-12-02');
    assert.ok(plan.tasks.some((task) => task.activityId === f.id));
    assert.equal(plan.skills.find((item) => item.label === 'Priority action')?.correct, 0);
    await f.database.exec('SET ROLE authenticated');
    await assert.rejects(f.database.query('SELECT * FROM study_activities'), /permission denied/);
    await assert.rejects(f.database.query('SELECT * FROM scenario_attempts'), /permission denied/);
  } finally {
    await f.database.close();
  }
});

test('the complete deck lists all prompt variants and previews do not mutate review state', async context => {
  const f = await activityFixture('vocabulary');
  context.after(() => f.database.close());
  const notes = Array.from({ length: 24 }, (_, index) => ({
    id: randomUUID(), term: 'Term ' + (index + 1), definition: 'Definition ' + (index + 1),
    context: 'Course context.', cloze: '{{answer}} belongs to this lesson.', tags: [],
    references: [{ sourceId, sourceTitle: 'Notes', position: 1, label: 'Page 1', evidence: 'Assess first.' }],
  }));
  await f.database.query('UPDATE study_activities SET payload=$2::jsonb WHERE id=$1',
    [f.id, JSON.stringify({ kind: 'vocabulary', notes, coverage: [] })]);
  await activityTransaction(f.transactional, owner, async (connection) => {
    const activity = await readActivity(connection, owner, f.id);
    await insertVocabularyCards(connection, owner, activity, notes);
    const detail = await activityDetail(connection, owner, f.id, 1, '');
    assert.equal(detail.cards.length, 72);
    assert.equal(detail.notes.items.length, 0);
    assert.ok(detail.cards.every(card => !('back' in card)));
    const management = await activityDetail(connection, owner, f.id, 2, '', true);
    assert.equal(management.notes.items.length, 4);
    assert.equal(management.cards.length, 72);
    const id = detail.cards[0].id;
    await connection.query(`UPDATE vocabulary_cards SET is_suspended=true,
      due_at=now()+interval '1 year',reveal_token=$2 WHERE id=$1`, [id, randomUUID()]);
    const before = await connection.query('SELECT * FROM vocabulary_cards ORDER BY id');
    const preview = await previewVocabulary(connection, owner, activity, id);
    assert.equal(preview.back, 'Definition 1');
    assert.equal('token' in preview, false);
    assert.deepEqual((await connection.query('SELECT * FROM vocabulary_cards ORDER BY id')).rows, before.rows);
    assert.equal((await connection.query('SELECT id FROM vocabulary_reviews')).rows.length, 0);
    await assert.rejects(previewVocabulary(connection, stranger, activity, id), /not found/);
    await assert.rejects(previewVocabulary(connection, owner, { ...activity, id: randomUUID() }, id), /not found/);
  });
});

test('vocabulary ratings advance once, bury siblings, preserve metadata, and export escaped content', async () => {
  const f = await activityFixture('vocabulary');
  const now = new Date('2030-12-02T12:00:00Z');
  const note = {
    id: randomUUID(),
    term: 'Assessment',
    definition: 'Check for new findings.',
    context: '<script>alert(1)</script>\nCompare A < B.',
    cloze: '{{answer}} checks for new findings.',
    tags: ['clinical cues'],
    references: [
      {
        sourceId,
        sourceTitle: 'Course notes',
        position: 1,
        label: 'Page 1',
        evidence: 'Assess first.',
      },
    ],
  };
  await f.database.query('UPDATE study_activities SET payload=$2::jsonb WHERE id=$1', [
    f.id,
    JSON.stringify({ kind: 'vocabulary', notes: [note], coverage: [] }),
  ]);
  const transaction = <T>(handle: Parameters<typeof activityTransaction<T>>[2]) =>
    activityTransaction(f.transactional, owner, handle);
  try {
    await transaction(async (connection) =>
      insertVocabularyCards(connection, owner, await readActivity(connection, owner, f.id), [note]),
    );
    const queue = await transaction(async (connection) =>
      vocabularyQueue(connection, owner, await readActivity(connection, owner, f.id), now),
    );
    assert.ok(noteCards(note, ['cloze'])[0].back.startsWith(note.term));
    assert.ok(queue.card);
    assert.equal('back' in queue.card, false);
    const cardId = queue.card.id;
    const change = (action: Parameters<typeof changeVocabularyReview>[3]) =>
      transaction(async (c) =>
        changeVocabularyReview(c, owner, await readActivity(c, owner, f.id), action, now),
      );
    await change({ action: 'preferences', timezone: 'America/New_York', newLimit: 1 });
    const revealed = await change({ action: 'reveal', cardId, revision: 0 });
    assert.ok('token' in revealed);
    if (!('token' in revealed) || typeof revealed.token !== 'string')
      throw new Error('Reveal missing token.');
    const request = {
      action: 'rate' as const,
      cardId,
      token: revealed.token,
      requestId: randomUUID(),
      rating: 'good' as const,
    };
    const rated = await change(request);
    assert.deepEqual(await change(request), rated);
    await assert.rejects(
      change({ ...request, requestId: randomUUID(), rating: 'easy' }),
      /not due|changed/,
    );
    const after = await transaction(async (c) =>
      vocabularyQueue(c, owner, await readActivity(c, owner, f.id), now),
    );
    assert.equal(after.card, null);
    assert.equal(after.cards, 1);
    assert.equal(after.remaining, 0);
    const events = await f.database.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM vocabulary_reviews',
    );
    assert.equal(events.rows[0].count, 1);
    await transaction(async (c) =>
      editVocabulary(c, owner, await readActivity(c, owner, f.id), {
        action: 'note',
        revision: 0,
        note: { ...note, tags: ['changed'] },
      }),
    );
    let saved = await f.database.query<{ schedule: object | null }>(
      'SELECT schedule FROM vocabulary_cards WHERE id=$1',
      [cardId],
    );
    assert.ok(saved.rows[0].schedule);
    await transaction(async (c) =>
      editVocabulary(c, owner, await readActivity(c, owner, f.id), {
        action: 'note',
        revision: 1,
        note: { ...note, definition: 'A corrected definition.' },
      }),
    );
    saved = await f.database.query('SELECT schedule FROM vocabulary_cards WHERE id=$1', [cardId]);
    assert.equal(saved.rows[0].schedule, null);
    const archive = await transaction(async (c) =>
      exportVocabulary(await readActivity(c, owner, f.id)),
    );
    const files = unzipSync(archive);
    assert.ok(files['Basic.txt']);
    assert.ok(files['Cloze.txt']);
    const text = strFromU8(files['Basic.txt']);
    assert.equal(text.includes('<script>'), false);
    assert.ok(text.includes('&lt;script&gt;'));
    assert.ok(text.includes('Course notes'));
    assert.equal(text.includes(sourceId), false);
    assert.ok(strFromU8(files['Cloze.txt']).includes('{{c1::Assessment}}'));
    assert.equal(studyDay(new Date('2030-03-10T04:30:00Z'), 'America/New_York'), '2030-03-09');
    await f.database.exec('SET ROLE anon');
    await assert.rejects(f.database.query('SELECT * FROM vocabulary_reviews'), /permission denied/);
    await assert.rejects(f.database.query('SELECT * FROM vocabulary_cards'), /permission denied/);
  } finally {
    await f.database.close();
  }
});

test('generation replaces invented citation metadata, rejects ungrounded facts, and skips duplicates', async () => {
  const reference = {
    sourceId,
    sourceTitle: 'Invented title',
    position: 1,
    label: 'Wrong label',
    evidence: 'Assess first.',
  };
  const note = {
    term: 'Assessment',
    definition: 'Assess first.',
    context: '',
    cloze: '{{answer}} comes first.',
    tags: [],
    references: [reference],
  };
  const result = await generateActivityBatch({
    kind: 'vocabulary',
    difficulty: 'easy',
    sources: [
      {
        id: sourceId,
        title: 'Real course notes',
        sections: [
          {
            position: 1,
            label: 'Slide 1',
            body: 'Assess first. Review findings.',
            status: 'ready',
          },
        ],
      },
    ],
    excluded: [],
    target: 10,
    apiKey: 'fixture',
    model: 'fixture',
    fetcher: async () =>
      Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Terminology',
                    cases: [],
                    gaps: [],
                    notes: [
                      note,
                      note,
                      {
                        ...note,
                        term: 'Unsupported',
                        references: [{ ...reference, evidence: 'Not in source.' }],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
  });
  assert.equal(result.payload.kind, 'vocabulary');
  if (result.payload.kind !== 'vocabulary') throw new Error('Wrong activity.');
  assert.equal(result.payload.notes.length, 1);
  assert.equal(result.payload.notes[0].references[0].sourceTitle, 'Real course notes');
  assert.ok(result.payload.coverage.some((message) => message.includes('unverified')));
});

test('the activity worker checkpoints grounded notes and creates review cards', async () => {
  const f = await activityFixture('vocabulary');
  try {
    await f.database.query(
      `INSERT INTO study_sources(id,owner_id,study_set_id,title,kind)
      VALUES($1,$2,$3,'Worker notes','text')`,
      [sourceId, owner, setId],
    );
    await f.database.query(
      `INSERT INTO study_source_sections(source_id,owner_id,position,label,body,status)
      VALUES($1,$2,1,'Page 1','Assess first.','ready')`,
      [sourceId, owner],
    );
    await f.database.query(
      `UPDATE study_activities SET status='queued',payload=NULL,
      source_ids=ARRAY[$2::uuid] WHERE id=$1`,
      [f.id, sourceId],
    );
    const worked = await processNextActivity({
      database: { ...testDatabase(f.database), ...f.transactional },
      apiKey: 'fixture',
      model: 'fixture',
      fetcher: async () =>
        Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'Review terms',
                      cases: [],
                      gaps: [],
                      notes: [
                        {
                          term: 'Assessment',
                          definition: 'Assess first.',
                          context: '',
                          cloze: '{{answer}} comes first.',
                          tags: [],
                          references: [
                            {
                              sourceId,
                              sourceTitle: '',
                              position: 1,
                              label: '',
                              evidence: 'Assess first.',
                            },
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
    });
    assert.equal(worked, true);
    const result = await f.database.query<{ status: string; batch_cursor: number }>(
      'SELECT status,batch_cursor FROM study_activities WHERE id=$1',
      [f.id],
    );
    assert.equal(result.rows[0].status, 'completed');
    assert.equal(result.rows[0].batch_cursor, 1);
    const cards = await f.database.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM vocabulary_cards',
    );
    assert.equal(cards.rows[0].count, 3);
  } finally {
    await f.database.close();
  }
});

test('generation keeps earlier batches when a later provider batch fails repeatedly', async () => {
  const f = await activityFixture('vocabulary');
  try {
    await f.database.query(
      `INSERT INTO study_sources(id,owner_id,study_set_id,title,kind)
      VALUES($1,$2,$3,'Long teaching notes','text')`,
      [sourceId, owner, setId],
    );
    await f.database.query(
      `INSERT INTO study_source_sections(source_id,owner_id,position,label,body,status)
      SELECT $1,$2,position,'Page '||position,'Assess first.','ready' FROM generate_series(1,25) position`,
      [sourceId, owner],
    );
    await f.database.query(
      `UPDATE study_activities SET status='queued',payload=NULL,
      source_ids=ARRAY[$2::uuid] WHERE id=$1`,
      [f.id, sourceId],
    );
    let calls = 0;
    const models: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      models.push(String(input));
      calls++;
      if (calls > 1) return new Response('', { status: 503 });
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Partial deck',
                    cases: [],
                    gaps: [],
                    notes: [
                      {
                        term: 'Assessment',
                        definition: 'Assess first.',
                        context: '',
                        cloze: '{{answer}} comes first.',
                        tags: [],
                        references: [
                          {
                            sourceId,
                            sourceTitle: '',
                            position: 1,
                            label: '',
                            evidence: 'Assess first.',
                          },
                        ],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      });
    };
    for (let pass = 0; pass < 4; pass++) {
      await f.database.query('UPDATE study_activities SET available_at=now() WHERE id=$1', [f.id]);
      await processNextActivity({
        database: { ...testDatabase(f.database), ...f.transactional },
        apiKey: 'fixture',
        model: 'gemini-flash-latest',
        fetcher,
      });
    }
    const row = await activityTransaction(f.transactional, owner, (c) =>
      readActivity(c, owner, f.id),
    );
    assert.equal(row.status, 'completed');
    assert.equal(row.payload?.kind, 'vocabulary');
    assert.ok(row.payload?.coverage.some((message) => message.includes('omitted')));
    if (row.payload?.kind === 'vocabulary') assert.equal(row.payload.notes.length, 1);
    assert.ok(models.some((model) => model.includes('gemini-3.5-flash-lite')));
  } finally {
    await f.database.close();
  }
});

test('scenario count-up timing remains paused across reads and excludes paused time from points', async () => {
  const f = await activityFixture();
  const attemptId = randomUUID();
  const start = Date.parse('2030-12-02T12:00:00Z');
  const change = (action: Parameters<typeof changeScenario>[3], elapsed: number) =>
    activityTransaction(f.transactional, owner, async (connection) =>
      changeScenario(
        connection,
        owner,
        await readActivity(connection, owner, f.id),
        action,
        new Date(start + elapsed),
      ),
    );
  try {
    await change({ action: 'start', caseId: f.caseId, requestId: attemptId, timed: true }, 0);
    let view = await change({ action: 'pause', attemptId }, 5000);
    assert.equal(view.elapsedMs, 5000);
    view = await change({ action: 'attempt', attemptId }, 25000);
    assert.equal(view.elapsedMs, 5000);
    assert.equal(view.isPaused, true);
    await assert.rejects(
      change({ action: 'answer', attemptId, position: 0, choices: ['a'] }, 25000),
      /Resume/,
    );
    await change({ action: 'resume', attemptId }, 30000);
    view = await change({ action: 'answer', attemptId, position: 0, choices: ['a'] }, 35000);
    assert.equal(view.review, null);
    const saved = await f.database.query<{ answers: { elapsedMs: number; speedPoints: number }[] }>(
      'SELECT answers FROM scenario_attempts WHERE id=$1',
      [attemptId],
    );
    assert.equal(saved.rows[0].answers[0].elapsedMs, 10000);
    assert.equal(saved.rows[0].answers[0].speedPoints, 66);
  } finally {
    await f.database.close();
  }
});

test('activity queue scopes sources to their owner and reuses matching request IDs', async () => {
  const f = await activityFixture('vocabulary');
  try {
    await f.database.query(
      `INSERT INTO study_sources(id,owner_id,study_set_id,title,kind)
      VALUES($1,$2,$3,'Queue notes','text')`,
      [sourceId, owner, setId],
    );
    await f.database.query(
      `INSERT INTO study_source_sections(source_id,owner_id,position,label,body,status)
      VALUES($1,$2,1,'Page 1','Assess first.','ready')`,
      [sourceId, owner],
    );
    const input = {
      requestId: randomUUID(),
      kind: 'vocabulary' as const,
      difficulty: 'easy' as const,
      variants: ['basic' as const],
      excludeTerms: [],
    };
    const queued = await queueActivity(f.transactional, owner, setId, input);
    await assert.rejects(queueActivity(f.transactional, owner, setId,
      { ...input, requestId: randomUUID(), kind: 'scenario' }), /included in medium and hard quizzes/);
    assert.deepEqual(await queueActivity(f.transactional, owner, setId, input), queued);
    await assert.rejects(queueActivity(f.transactional, stranger, setId, input), /not found/);
    await assert.rejects(
      queueActivity(f.transactional, owner, setId, { ...input, kind: 'scenario' }),
      /different options/,
    );
  } finally {
    await f.database.close();
  }
});

test('the web drain completes a long deck without counting fallback wait cycles as batches', async () => {
  const f = await activityFixture('vocabulary');
  try {
    await f.database.query(
      `INSERT INTO study_sources(id,owner_id,study_set_id,title,kind)
      VALUES($1,$2,$3,'Multi-batch notes','text')`,
      [sourceId, owner, setId],
    );
    await f.database.query(
      `INSERT INTO study_source_sections(source_id,owner_id,position,label,body,status)
      SELECT $1,$2,position,'Page '||position,'Assess first.','ready' FROM generate_series(1,41) position`,
      [sourceId, owner],
    );
    await f.database.query(
      `UPDATE study_activities SET status='queued',payload=NULL,
      source_ids=ARRAY[$2::uuid] WHERE id=$1`,
      [f.id, sourceId],
    );
    await drainActivity({
      database: { ...testDatabase(f.database), ...f.transactional },
      apiKey: 'fixture',
      model: 'gemini-flash-latest',
      target: { id: f.id, owner },
      fetcher: async (input, request) => {
        if (String(input).includes('gemini-flash-latest')) return new Response('', { status: 503 });
        const body = z
          .object({
            contents: z.array(z.object({ parts: z.array(z.object({ text: z.string() })) })),
          })
          .parse(JSON.parse(String(request?.body)));
        const material = z
          .object({
            sources: z.array(z.object({ sections: z.array(z.object({ position: z.number() })) })),
          })
          .parse(JSON.parse(body.contents[0].parts[0].text));
        const position = material.sources[0].sections[0].position;
        return Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'Complete deck',
                      cases: [],
                      gaps: [],
                      notes: [
                        {
                          term: 'Assessment ' + position,
                          definition: 'Assess first.',
                          context: '',
                          cloze: '',
                          tags: [],
                          references: [
                            {
                              sourceId,
                              position,
                              sourceTitle: '',
                              label: '',
                              evidence: 'Assess first.',
                            },
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        });
      },
    });
    const activity = await activityTransaction(f.transactional, owner, (c) =>
      readActivity(c, owner, f.id),
    );
    assert.equal(activity.status, 'completed');
    if (activity.payload?.kind !== 'vocabulary') throw new Error('Missing vocabulary.');
    assert.equal(activity.payload.notes.length, 3);
  } finally {
    await f.database.close();
  }
});


test('overview counts only eligible due vocabulary in the owner timezone and never rates cards', async context => {
  const f = await activityFixture('vocabulary');
  context.after(() => f.database.close());
  await f.database.query('UPDATE study_activities SET title=$2 WHERE id=$1', [f.id, 'Assessment vocabulary']);
  const now = new Date('2026-12-03T01:00:00Z');
  await f.database.query(`INSERT INTO vocabulary_preferences(owner_id,timezone,new_limit) VALUES($1,'America/New_York',20)`, [owner]);
  for (const [index, state] of [
    { schedule: '{}', due: '2026-12-01', suspended: false, buried: null },
    { schedule: '{}', due: '2026-12-01', suspended: false, buried: '2026-12-03' },
    { schedule: '{}', due: '2026-12-01', suspended: false, buried: '2026-12-02' },
    { schedule: '{}', due: '2026-12-01', suspended: true, buried: null },
    { schedule: null, due: '2026-12-01', suspended: false, buried: null },
    { schedule: '{}', due: '2026-12-05', suspended: false, buried: null },
  ].entries()) {
    await f.database.query(`INSERT INTO vocabulary_cards
      (id,owner_id,activity_id,note_id,kind,front,back,schedule,due_at,is_suspended,buried_day)
      VALUES($1,$2,$3,$4,'basic',$5,'Definition',$6::jsonb,$7,$8,$9)`,
      [randomUUID(),owner,f.id,randomUUID(),'Term '+index,state.schedule,state.due,state.suspended,state.buried]);
  }
  const server = testDatabase(f.database);
  const before = (await f.database.query('SELECT * FROM vocabulary_cards ORDER BY id')).rows;
  const overview = await readStudyOverview(server, owner, setId, now);
  assert.deepEqual(overview.dueDecks, [{ id: f.id, title: 'Assessment vocabulary', due: 2 }]);
  assert.equal(overview.recent[0].kind, 'vocabulary');
  assert.deepEqual((await f.database.query('SELECT * FROM vocabulary_cards ORDER BY id')).rows, before);
  assert.equal((await f.database.query('SELECT id FROM vocabulary_reviews')).rows.length, 0);
  await assert.rejects(readStudyOverview(server, stranger, setId, now), /not found/);
});
