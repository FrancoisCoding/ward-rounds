import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { expect, test } from '@playwright/test';
import type { TActivityDetail } from '../lib/study-activity-views';
import { scenarioView } from '../lib/server/scenario-play';
import { gradeWardAnswer } from '../lib/solo-scoring';
import { activityActionSchema, activityInputSchema } from '../lib/study-activities';
import { exportVocabulary } from '../lib/server/vocabulary-content';
import type { IQuizQuestion } from '../lib/quiz-contract';

function fixture() {
  const id = randomUUID();
  const setId = randomUUID();
  const sourceId = randomUUID();
  const noteId = randomUUID();
  const caseId = randomUUID();
  const cardId = randomUUID();
  const reference = {
    sourceId,
    sourceTitle: 'Course notes',
    position: 1,
    label: 'Page 1',
    evidence: 'Assess first.',
  };
  const question: IQuizQuestion = {
    id: 'q1',
    format: 'multiple_choice',
    originalPrompt: null,
    prompt: 'Which action comes first?',
    choices: [
      { id: 'a', text: 'Assess the change' },
      { id: 'b', text: 'Ignore the change' },
    ],
    correctChoiceIds: ['a'],
    topic: 'Assessment',
    skill: 'Prioritize',
    rationale: 'Assess first.',
    tip: 'Look for changed findings.',
    rubric: [],
    citations: [reference],
  };
  const scenario = {
    id: caseId,
    title: 'Fictional patient case',
    assessment: 'New findings reported.',
    notes: 'A fictional chart for learning.',
    diagnosisKind: 'medical_condition' as const,
    questions: [
      question,
      { ...question, id: 'q2', prompt: 'Which diagnosis fits the cues?' },
      { ...question, id: 'q3', prompt: 'Which continued care is appropriate?' },
    ],
  };
  const note = {
    id: noteId,
    term: 'Assessment',
    definition: 'Gather and interpret findings.',
    context: 'Compare current findings with the prior assessment.',
    cloze: '{{answer}} gathers findings.',
    references: [reference],
    tags: ['clinical cues'],
  };
  const detail = {
    id,
    study_set_id: setId,
    title: 'Practice activity',
    description: '',
    kind: 'scenario' as 'scenario' | 'vocabulary',
    status: 'completed' as const,
    revision: 0,
    created_at: new Date().toISOString(),
    error_message: null,
    variants: ['basic' as const, 'reverse' as const, 'cloze' as const],
    coverage: [],
    cases: [{ id: caseId, title: scenario.title, diagnosisKind: scenario.diagnosisKind }],
    notes: { items: [note], total: 1, page: 1 },
    cards: [{ id: cardId, note_id: noteId, kind: 'basic', front: note.term, is_suspended: false }],
    queue: {
      due: 0,
      upcoming: 0,
      new: 1,
      nextDue: null,
      events: 0,
      cards: 0,
      remaining: 20,
      day: '2026-12-02',
      preferences: { timezone: 'America/New_York', newLimit: 20, isConfigured: true },
      card: { id: cardId, noteId, kind: 'basic', front: note.term, revision: 0 } as NonNullable<
        TActivityDetail['queue']
      >['card'],
    },
    attempts: [] as {
      id: string;
      case_id: string;
      completed: boolean;
      accuracy: number | null;
      started_at: string;
    }[],
  };
  return { id, setId, sourceId, cardId, caseId, note, scenario, detail };
}

async function signIn(page: import('@playwright/test').Page) {
  await page.request.post('/api/session', {
    data: {
      email: 'activities-' + randomUUID() + '@example.test',
      password: 'test-password',
    },
  });
}

test('exam-mode case play locks answers, resumes, and reveals the completed case review', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const f = fixture();
  expect((await page.request.get('/api/study-activities/' + f.id)).status()).toBe(401);
  await signIn(page);
  const attempt = {
    id: randomUUID(),
    snapshot: f.scenario,
    answers: [] as {
      choices: string[];
      accuracyPoints: number;
      speedPoints: number;
      elapsedMs: null;
    }[],
    timed: false,
    question_started_at: new Date(),
    paused_at: null,
    elapsed_ms: 0,
    completed_at: null as Date | null,
  };
  await page.route('**/api/study-activities/' + f.id + '**', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: f.detail });
    const action = activityActionSchema.parse(route.request().postDataJSON());
    if (action.action === 'start') {
      attempt.answers = [];
      attempt.completed_at = null;
    }
    if (action.action === 'answer') {
      await setTimeout(150);
      const grade = gradeWardAnswer(f.scenario.questions[action.position], action.choices, null, 2);
      if (!grade) throw new Error('Invalid browser selection.');
      attempt.answers.push({ choices: action.choices, ...grade, elapsedMs: null });
      attempt.completed_at = attempt.answers.length === 3 ? new Date() : null;
    }
    f.detail.attempts = [
      {
        id: attempt.id,
        case_id: f.caseId,
        completed: Boolean(attempt.completed_at),
        accuracy: null,
        started_at: new Date().toISOString(),
      },
    ];
    return route.fulfill({ json: scenarioView(attempt) });
  });
  await page.goto('/study/activities/' + f.id);
  await page.getByRole('button', { name: 'Start case', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Which action comes first?' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio').first()).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio').first()).toBeChecked();
  if (!(await page.getByRole('radio', { name: 'Ignore the change', exact: true }).isChecked())) {
    await page.keyboard.press('ArrowDown');
  }
  await expect(page.getByRole('radio', { name: 'Ignore the change', exact: true })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Submit and continue', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Which diagnosis fits the cues?' })).toBeVisible();
  await expect(page.getByText('Assess first.', { exact: true })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Resume case', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Which diagnosis fits the cues?' })).toBeFocused();
  await page.getByLabel('Assess the change', { exact: true }).check();
  await page.getByRole('button', { name: 'Submit and continue', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Which continued care is appropriate?' }),
  ).toBeFocused();
  await page.getByLabel('Assess the change', { exact: true }).check();
  await page.getByRole('button', { name: 'Submit and review case' }).click();
  await expect(page.getByRole('heading', { name: 'Case review', exact: true })).toBeFocused();
  await expect(page.getByText('67% accuracy', { exact: false })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'Replay case' }).click();
  await expect(page.getByRole('heading', { name: 'Which action comes first?' })).toBeVisible();
});

test('vocabulary review retries the same rating, edits notes, and downloads an Anki bundle', async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const f = fixture();
  f.detail.kind = 'vocabulary';
  await signIn(page);
  let ratingId = '';
  let ratingAttempts = 0;
  await page.route('**/api/study-activities/' + f.id + '**', async (route) => {
    if (route.request().method() === 'GET') {
      if (new URL(route.request().url()).searchParams.has('export')) {
        const archive = exportVocabulary({
          ...f.detail,
          source_ids: [f.sourceId],
          difficulty: 'easy',
          exclude_terms: [],
          payload: { kind: 'vocabulary', notes: [f.note], coverage: [] },
        });
        return route.fulfill({ contentType: 'application/zip', body: Buffer.from(archive) });
      }
      return route.fulfill({ json: f.detail });
    }
    const action = activityActionSchema.parse(route.request().postDataJSON());
    if (action.action === 'reveal')
      return route.fulfill({
        json: {
          token: randomUUID(),
          back: f.note.definition,
          context: f.note.context,
          references: f.note.references,
        },
      });
    if (action.action === 'rate') {
      ratingAttempts++;
      if (!ratingId) ratingId = action.requestId;
      expect(action.requestId).toBe(ratingId);
      expect(action.rating).toBe('good');
      if (ratingAttempts === 1)
        return route.fulfill({ status: 503, json: { error: 'Retry this saved rating.' } });
      f.detail.queue.card = null;
      f.detail.queue.cards = 1;
      f.detail.queue.events = 1;
    }
    if (action.action === 'note') {
      f.note.definition = action.note.definition;
      f.detail.revision++;
    }
    return route.fulfill({ json: { saved: true } });
  });
  await page.goto('/study/activities/' + f.id);
  await expect(page.getByRole('button', { name: 'Flip to reveal answer for Assessment', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Answer: Gather and interpret findings. Flip back to the prompt.', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Answer: Gather and interpret findings/ })).toHaveAccessibleDescription(/Compare current findings with the prior assessment/);
  await page.screenshot({
    path: 'test-results/vocabulary-' + testInfo.project.name + '.png',
    fullPage: true,
  });
  for (let step = 0; step < 3; step++) await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Good Recalled normally', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Vocabulary review', exact: true }).getByRole('alert'),
  ).toContainText('Retry this saved rating.');
  await page.getByRole('button', { name: 'Retry saving rating' }).click();
  await expect(page.getByRole('heading', { name: "You're caught up for now" })).toBeVisible();
  await page.getByRole('button', { name: 'Deck options', exact: true }).click();
  await page.getByRole('button', { name: 'Manage cards', exact: true }).click();
  await page.getByText('Edit note and cards', { exact: true }).click();
  const editor = page.getByRole('form', { name: 'Edit Assessment' });
  await editor
    .getByRole('textbox', { name: 'Definition', exact: true })
    .fill('Check the current patient findings.');
  await editor.getByRole('button', { name: 'Save note' }).click();
  await expect(
    page.getByRole('paragraph').filter({ hasText: /^Check the current patient findings\.$/ }),
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back to deck options', exact: true }).click();
  await page.getByRole('button', { name: 'Export for Anki' }).click();
  expect((await download).suggestedFilename()).toBe('vocabulary-anki.zip');
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('all vocabulary prompts are visible and ungraded previews preserve the revealed review', async ({ page }, testInfo) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const f = fixture();
  f.detail.kind = 'vocabulary';
  f.detail.cards.push(...Array.from({ length: 23 }, (_, index) => ({
    id: randomUUID(), note_id: randomUUID(), kind: index % 2 ? 'reverse' : 'cloze',
    front: 'Card prompt ' + (index + 2), is_suspended: index === 22,
  })));
  let hasFailedPreview = false;
  let reveals = 0;
  let ratings = 0;
  await page.route('**/api/study-activities/' + f.id + '**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has('preview')) {
      if (!hasFailedPreview) {
        hasFailedPreview = true;
        return route.fulfill({ status: 503, json: { error: 'Please retry revealing this card.' } });
      }
      const card = f.detail.cards.find((item) => item.id === params.get('preview'));
      return route.fulfill({ json: { front: card?.front, back: 'An ungraded preview answer.',
        context: 'This future or suspended card can be browsed.', references: [] } });
    }
    if (route.request().method() === 'POST') {
      const action = activityActionSchema.parse(route.request().postDataJSON());
      if (action.action === 'reveal') {
        reveals++;
        return route.fulfill({ json: { token: randomUUID(), back: f.note.definition,
          context: f.note.context, references: [] } });
      }
      if (action.action === 'rate') ratings++;
    }
    return route.fulfill({ json: { ...f.detail, notes: { ...f.detail.notes, items: [] } } });
  });
  await page.goto('/study/activities/' + f.id);
  await expect(page.getByRole('button', { name: /^Preview (basic|reverse|cloze):/ })).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Export for Anki' })).toHaveCount(0);
  const last = page.getByRole('button', { name: 'Preview cloze: Card prompt 24', exact: true });
  await last.click();
  const previewFlip = page.getByRole('button', { name: 'Flip to reveal answer for Card prompt 24', exact: true });
  await expect(previewFlip).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('alert').filter({ hasText: 'Please retry revealing this card.' })).toBeVisible();
  await expect(previewFlip).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Good Recalled normally' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry reveal' }).click();
  await expect(page.getByText('An ungraded preview answer.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Good Recalled normally' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Return to review' }).click();
  await page.getByRole('button', { name: 'Preview reverse: Card prompt 3', exact: true }).click();
  await expect(page.getByText('Recall the term', { exact: true })).toBeVisible();
  const reverseFlip = page.getByRole('button', { name: 'Flip to reveal answer for Card prompt 3', exact: true });
  if (testInfo.project.use.hasTouch) await reverseFlip.tap();
  else await reverseFlip.click();
  await expect(page.getByText('An ungraded preview answer.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Return to review' }).click();
  const reviewFlip = page.getByRole('button', { name: 'Flip to reveal answer for Assessment', exact: true });
  await expect(reviewFlip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Good Recalled normally' })).toBeVisible();
  await last.click();
  await page.getByRole('button', { name: 'Return to review' }).click();
  await expect(page.getByRole('button', { name: 'Answer: Gather and interpret findings. Flip back to the prompt.', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Good Recalled normally' })).toBeVisible();
  const motion = page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('group', { name: 'Motion settings' });
  await motion.getByText('Motion:', { exact: false }).click();
  await motion.getByRole('radio', { name: 'Motion off', exact: true }).check();
  await motion.getByText('Motion:', { exact: false }).click();
  await expect(page.getByRole('button', { name: 'Good Recalled normally' })).toBeVisible();
  expect(reveals).toBe(1);
  expect(ratings).toBe(0);
  expect(await page.locator('.flashcard-face').evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  await page.getByRole('searchbox', { name: 'Search card prompts' }).fill('Card prompt 24');
  await expect(page.getByRole('button', { name: /^Preview (basic|reverse|cloze):/ })).toHaveCount(1);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
});

test('closing deck options preserves a continuation retry and reports its failure', async ({ page }) => {
  await signIn(page);
  const f = fixture();
  f.detail.kind = 'vocabulary';
  const requests: string[] = [];
  let releaseFailure: () => void = () => {};
  const failureReady = new Promise<void>(resolve => { releaseFailure = resolve; });
  await page.route('**/api/study-activities/' + f.id + '**', route =>
    route.fulfill({ json: f.detail }));
  await page.route('**/api/study-sets/' + f.setId + '/activities', async route => {
    const input = activityInputSchema.parse(route.request().postDataJSON());
    requests.push(input.requestId);
    if (requests.length === 1) await failureReady;
    await route.fulfill({ status: 503, json: { error: 'Could not queue more concepts. Retry safely.' } });
  });
  await page.goto('/study/activities/' + f.id);
  await page.getByRole('button', { name: 'Deck options', exact: true }).click();
  await page.getByRole('button', { name: 'Generate remaining concepts', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Queueing…', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Close deck options' }).click();
  releaseFailure();
  await expect(page.getByRole('region', { name: 'Notifications alt+T' }).getByText('Could not queue more concepts. Retry safely.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Flip to reveal answer for Assessment', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Deck options', exact: true }).click();
  await page.getByRole('button', { name: 'Generate remaining concepts', exact: true }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toBe(requests[0]);
});

test('the activity library shows generation progress and opens the generated activity', async ({
  page,
}) => {
  await signIn(page);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Activity course' },
  });
  const set = await created.json();
  await page.request.post('/api/study-sets/' + set.id, {
    multipart: { title: 'Notes', text: 'Assess first.' },
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const f = fixture();
  f.detail.study_set_id = set.id;
  f.detail.kind = 'vocabulary';
  let status = '';
  await page.route('**/api/study-sets/' + set.id + '/activities**', async (route) => {
    if (route.request().method() === 'POST') {
      const input = activityInputSchema.parse(route.request().postDataJSON());
      expect(input.kind).toBe('vocabulary');
      status = 'queued';
      return route.fulfill({ status: 202, json: { id: f.id } });
    }
    return route.fulfill({
      json: { items: status ? [{ ...f.detail, status }] : [], hasMore: false },
    });
  });
  await page.route('**/api/study-activities/' + f.id + '**', (route) =>
    route.fulfill({ json: f.detail }),
  );
  await page.goto('/study/sets/' + set.id + '/activities');
  await page.getByRole('button', { name: 'Scenario history', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Generate patient scenarios', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Patient scenario history', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vocabulary', exact: true }).click();
  await page.getByRole('button', { name: 'Generate vocabulary', exact: true }).click();
  await expect(page.getByText('Queued for generation', { exact: true })).toBeVisible();
  status = 'completed';
  await page.getByRole('link', { name: 'Open activity', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Practice activity', exact: true })).toBeVisible();
});
