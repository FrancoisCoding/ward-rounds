import { expectUnavailablePage } from '../../support/not-found-response';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { quizReportInputSchema, moderationInputSchema } from '../../../lib/quiz-reports';

const provider = 'http://127.0.0.1:3139';

test('guest reports preserve drafts and retry identity with an accessible reason menu', async ({ page, request }) => {
  const id = randomUUID();
  await request.put(provider + '/test/publication', { data: { quizId: id, publication: {
    listing: { title: 'Report practice', description: '', topic: '', tags: [],
      difficulty: 'easy', questionCount: 2, displayName: 'Study club' },
  } } });
  try {
    const endpoint = '/api/public-quizzes/' + id + '/reports';
    expect((await page.request.post(endpoint, {
      data: {}, headers: { origin: 'https://example.test' },
    })).status()).toBe(403);
    expect((await page.request.post(endpoint, { data: {} })).status()).toBe(400);
    let firstId = '';
    let attempts = 0;
    await page.route('**/api/public-quizzes/' + id + '/reports', async route => {
      const input = quizReportInputSchema.parse(route.request().postDataJSON());
      expect(input.category).toBe('patient_privacy');
      expect(input.commentId).toBeNull();
      expect(input.detail).toBe('This question includes identifying information.');
      if (!firstId) firstId = input.id;
      expect(input.id).toBe(firstId);
      attempts++;
      await route.fulfill(attempts === 1
        ? { status: 503, json: { error: 'Try again shortly.' } }
        : { json: { saved: true } });
    });
    await page.goto('/quizzes/' + id);
    await page.getByRole('button', { name: 'Report quiz', exact: true }).click();
    const form = page.getByRole('form', { name: 'Report quiz' });
    await form.getByRole('combobox', { name: 'Report reason' }).click();
    await page.getByRole('option', { name: 'Patient-identifying information' }).click();
    await form.getByLabel('Describe the issue').fill('This question includes identifying information.');
    await form.getByRole('button', { name: 'Submit report' }).click();
    await expect(form.getByRole('alert')).toHaveText('Try again shortly.');
    await expect(form.getByLabel('Describe the issue')).toHaveValue('This question includes identifying information.');
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    await form.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByText('Report submitted for review.')).toBeVisible();
    await expect(form).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Report quiz', exact: true })).toBeFocused();
  } finally {
    await request.put(provider + '/test/publication', { data: { quizId: id, publication: null } });
  }
});

test('moderation is private and reviewers can inspect evidence and save a resolution', async ({ page, request }) => {
  expect((await page.request.get('/api/moderation/reports')).status()).toBe(401);
  expect((await page.request.post('/api/moderation/reports', {
    data: {}, headers: { origin: 'https://example.test' },
  })).status()).toBe(403);
  const email = 'moderator-' + randomUUID() + '@example.test';
  await page.request.post('/api/session', { data: { email, password: 'test-password' } });
  expect((await page.request.get('/api/moderation/reports')).status()).toBe(403);
  expect((await page.request.post('/api/moderation/reports', { data: {
    reportId: randomUUID(), action: 'take_down', note: 'Unauthorized attempt.',
  } })).status()).toBe(403);
  await expectUnavailablePage(await page.goto('/moderation'));
  await expect(page.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible();
  await request.put(provider + '/test/moderator', { data: { email, enabled: true } });
  const id = randomUUID();
  let isResolved = false;
  await page.route('**/api/moderation/reports**', async route => {
    if (route.request().method() === 'POST') {
      const input = moderationInputSchema.parse(route.request().postDataJSON());
      expect(input.reportId).toBe(id);
      expect(input.action).toBe('take_down');
      expect(input.note).toBe('Remove identifying information before republishing.');
      isResolved = true;
      return route.fulfill({ json: { saved: true } });
    }
    if (new URL(route.request().url()).searchParams.has('report')) {
      return route.fulfill({ json: {
        id, title: 'Reported assessment', category: 'patient_privacy', detail: 'Review privacy.',
        targetKind: 'quiz', commentBody: null, status: 'open', resolution: null,
        hasHold: false, hasQuiz: true, evidence: { title: 'Reported assessment', description: '',
          questions: [{ prompt: 'Which cue?', caseChart: null, bowTie: null,
            groups: [{ label: 'Answers', choices: [{ text: 'Assessment', isCorrect: true }] }],
            rationale: 'Assess first.', tip: '', rubric: [] }] }, events: [],
      } });
    }
    return route.fulfill({ json: { hasMore: false, items: isResolved ? [] : [{
      id, quiz_title: 'Reported assessment', category: 'patient_privacy', target_kind: 'quiz',
      created_at: new Date().toISOString(), status: 'open', resolution: null,
      has_hold: false, has_quiz: true,
    }] } });
  });
  try {
    await page.goto('/moderation');
    await page.getByRole('button', { name: 'Review report', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Review report' })).toBeFocused();
    await page.getByText('Reported quiz content', { exact: true }).click();
    await page.getByText('Which cue?', { exact: true }).click();
    await expect(page.getByText(/Assessment.*Correct/)).toBeVisible();
    await page.getByRole('combobox', { name: 'Resolution', exact: true }).selectOption('take_down');
    await page.getByLabel('Moderation note').fill('Remove identifying information before republishing.');
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Apply moderation action' }).click();
    await expect(page.getByText('Moderation action saved.')).toBeVisible();
    await expect(page.getByText('No open reports.')).toBeVisible();
  } finally {
    await request.put(provider + '/test/moderator', { data: { email, enabled: false } }).catch(() => {});
  }
});
