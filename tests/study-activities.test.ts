import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createStudyDatabase } from './study-database-fixture.mjs';
import { testDatabase } from './database-adapter';
import { activityTransaction, readActivity } from '../lib/server/activity-store';
import { changeScenario } from '../lib/server/scenario-play';
import type { IQuizQuestion } from '../lib/quiz-contract';

const owner = '10000000-0000-4000-8000-000000000001';
const stranger = '10000000-0000-4000-8000-000000000002';
const setId = '20000000-0000-4000-8000-000000000001';
const sourceId = '30000000-0000-4000-8000-000000000001';
const question: IQuizQuestion = {
  id: 'q1', format: 'multiple_choice', prompt: 'Which action?', originalPrompt: null,
  topic: 'Assessment', skill: 'Prioritize', choices: [{ id: 'a', text: 'Assess' },
    { id: 'b', text: 'Ignore' }], correctChoiceIds: ['a'], rubric: [],
  rationale: 'Assessment is the priority in these notes.', tip: 'Review the initial cues.',
  citations: [{ sourceId, sourceTitle: 'Course notes', position: 1,
    label: 'Page 1', evidence: 'Assess first.' }],
};

export async function activityFixture(kind: 'scenario' | 'vocabulary' = 'scenario') {
  const database = await createStudyDatabase(true, true);
  await database.query('INSERT INTO auth.users VALUES ($1),($2)', [owner, stranger]);
  await database.query('INSERT INTO study_sets(id,owner_id,title) VALUES($1,$2,$3)',
    [setId, owner, 'Practice']);
  const id = randomUUID(); const caseId = randomUUID();
  const payload = kind === 'scenario' ? { kind, coverage: [], cases: [{
    id: caseId, title: 'Fictional case', assessment: 'New findings.', notes: 'Fictional notes.',
    diagnosisKind: 'medical_condition', questions: [question,
      { ...question, id: 'q2' }, { ...question, id: 'q3' }],
  }] } : { kind, coverage: [], notes: [] };
  await database.query(`INSERT INTO study_activities
    (id,owner_id,study_set_id,kind,source_ids,difficulty,variants,status,payload)
    VALUES($1,$2,$3,$4,'{}','easy',ARRAY['basic','reverse','cloze'],'completed',$5::jsonb)`,
  [id, owner, setId, kind, JSON.stringify(payload)]);
  const adapter = testDatabase(database);
  const transactional = { async connect() { return { ...adapter, release() {} }; } };
  return { database, transactional, id, caseId, owner, stranger, setId, sourceId };
}

test('exam scenarios save and resume without revealing outcomes until the final stage', async () => {
  const f = await activityFixture();
  const attemptId = randomUUID();
  const change = (action: Parameters<typeof changeScenario>[3], user = owner) =>
    activityTransaction(f.transactional, user, async connection =>
      changeScenario(connection, user, await readActivity(connection, user, f.id), action));
  try {
    let view = await change({ action: 'start', caseId: f.caseId,
      timed: false, requestId: attemptId });
    assert.equal(view.review, null);
    assert.equal(JSON.stringify(view).includes('correctChoiceIds'), false);
    await assert.rejects(change({ action: 'attempt', attemptId }, stranger), /not found/);
    view = await change({ action: 'answer', attemptId, position: 0, choices: ['b'] });
    assert.equal(view.cursor, 1); assert.equal(view.review, null);
    assert.equal(JSON.stringify(view).includes('rationale'), false);
    view = await change({ action: 'attempt', attemptId });
    assert.deepEqual(view.savedChoices, [['b']]);
    await assert.rejects(change({ action: 'answer', attemptId, position: 0, choices: ['a'] }), /locked/);
    view = await change({ action: 'answer', attemptId, position: 1, choices: ['a'] });
    assert.equal(view.review, null);
    view = await change({ action: 'answer', attemptId, position: 2, choices: ['a'] });
    assert.equal(view.completed, true);
    assert.equal(view.review?.[0].accuracyPoints, 0);
    assert.equal(view.review?.[1].accuracyPoints, 100);
    view = await change({ action: 'answer', attemptId, position: 2, choices: ['a'] });
    assert.equal(view.review?.length, 3);
    await f.database.exec('SET ROLE authenticated');
    await assert.rejects(f.database.query('SELECT * FROM study_activities'), /permission denied/);
    await assert.rejects(f.database.query('SELECT * FROM scenario_attempts'), /permission denied/);
  } finally { await f.database.close(); }
});
