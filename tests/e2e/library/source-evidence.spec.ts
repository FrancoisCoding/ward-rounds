import { expectUnavailablePage } from '../../support/not-found-response';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { z } from 'zod';
import type { IAttemptView } from '../../../lib/ward-contract';

const identity = z.object({ id: z.uuid() });
const garbled = '0ĞƐƚƌƵĐƚŝŽŶ↑ŽĨ↑ƉĂƌŝĞƚĂů↑ĐĞůůƐ↑ї↑ achlorhydria';

test('references disclose readable excerpts and source review preserves flagged stored text', async ({
  page,
}, testInfo) => {
  const session = await page.request.post('/api/session', {
    data: {
      email: `evidence-${randomUUID()}@example.test`,
      password: 'student-test-password',
    },
  });
  expect(session.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Text quality' } });
  const setId = identity.parse(await created.json()).id;
  async function addNote(title: string, text: string) {
    const uploaded = await page.request.post('/api/study-sets/' + setId, {
      multipart: { title, text },
    });
    expect(uploaded.status()).toBe(201);
    return identity.parse(await uploaded.json()).id;
  }
  const damaged = await addNote('Damaged lecture', garbled);
  await page.goto('/study?view=quizzes&setId=' + setId);
  await expect(page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ })).toBeDisabled();
  await page.goto('/study/sources/' + damaged + '?position=1');
  await expect(page.getByRole('status').filter({ hasText: 'Text needs review.' })).toBeVisible();
  await expect(page.getByRole('main').getByText(garbled, { exact: true })).toBeHidden();
  const stored = page.getByRole('main').getByText('Show stored extracted text', { exact: true });
  await stored.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('main').getByText(garbled, { exact: true })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('main').getByText(garbled, { exact: true })).toBeHidden();
  const readable = 'SpO₂ ≥ 92%; μg; ↑ BP → reassess. Café, Müller, Łódź.';
  const longTitle = 'Instructor assessment notes ' + 'clinical comparisons '.repeat(6);
  const clean = await addNote(longTitle, readable);
  const recovered = await addNote('Encoding example', 'CafÃ© discussion â†’ compare findings.');
  await page.goto('/study/sources/' + recovered + '?position=1');
  await expect(
    page.getByRole('main').getByText('Café discussion → compare findings.', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('main')
      .getByText('Encoding artifacts repaired for display. Stored material is unchanged.'),
  ).toBeVisible();
  const quizId = randomUUID();
  const attemptId = randomUUID();
  const attempt: IAttemptView = {
    id: attemptId,
    quizId,
    wardIndex: 0,
    isPreviousLayout: false,
    title: 'Reference practice',
    cursor: 0,
    questionCount: 1,
    scoredQuestionCount: 1,
    questionStartedAt: null,
    questionElapsedMs: null,
    completedAt: null,
    score: null,
    accuracyPoints: 100,
    speedPoints: 0,
    totalPoints: 100,
    usesSpeedPoints: false,
    question: {
      id: 'one',
      topic: 'Assessment',
      format: 'multiple_choice',
      prompt: 'Which finding needs comparison?',
      choices: [
        { id: 'a', text: 'A new finding' },
        { id: 'b', text: 'The schedule' },
      ],
    },
    feedback: {
      questionId: 'one',
      choiceIds: ['a'],
      response: '',
      score: 100,
      correctChoiceIds: ['a'],
      rubric: [],
      rationale: 'Compare new findings with baseline.',
      tip: 'Check the source.',
      citations: [
        {
          sourceId: clean,
          sourceTitle: longTitle,
          position: 1,
          label: 'Notes',
          evidence: readable,
        },
        {
          sourceId: damaged,
          sourceTitle: 'Damaged lecture',
          position: 1,
          label: 'Notes',
          evidence: garbled,
        },
        {
          sourceId: recovered,
          sourceTitle: 'Encoding example',
          position: 1,
          label: 'Notes',
          evidence: 'CafÃ© discussion â†’ compare findings.',
        },
      ],
    },
  };
  await page.route('**/api/quiz-attempts/' + attemptId + '**', (route) =>
    route.fulfill({ json: attempt }),
  );
  await page.route('**/api/quizzes/' + quizId + '/highlights', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto('/solo?quizId=' + quizId + '&attempt=' + attemptId);
  const sourceLink = page.getByRole('link', { name: longTitle + ' · Notes', exact: true });
  await expect(sourceLink).toBeVisible();
  await expect(sourceLink).toHaveAttribute('href', '/study/sources/' + clean + '?position=1');
  const excerpts = page
    .getByText('Show source excerpt', { exact: false })
    .filter({ has: page.locator('span') });
  await expect(excerpts).toHaveCount(3);
  await expect(page.getByRole('main').getByText(readable, { exact: true })).toBeHidden();
  await excerpts.nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main').getByText(readable, { exact: true })).toBeVisible();
  await excerpts.nth(1).click();
  await expect(
    page.getByRole('main').getByText('This excerpt could not be read reliably.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText(garbled, { exact: true })).toHaveCount(0);
  await excerpts.nth(2).click();
  await expect(
    page.getByRole('main').getByText('Café discussion → compare findings.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('main').getByText('Encoding artifacts repaired for display.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Current score' }).locator('dd .sr-only'),
  ).toHaveText(['100']);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('source-excerpts.png'), fullPage: true });
});

test('source review redirects guests and never reveals another account source', async ({
  page,
  browser,
}) => {
  await page.request.post('/api/session', {
    data: {
      email: 'source-owner-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
  const set = await page.request.post('/api/study-sets', {
    data: { title: 'Private source owner' },
  });
  const setId = identity.parse(await set.json()).id;
  const uploaded = await page.request.post('/api/study-sets/' + setId, {
    multipart: { title: 'Owner-only source heading', text: 'Owner-only source body.' },
  });
  const sourceId = identity.parse(await uploaded.json()).id;
  const outsider = await browser.newContext({ baseURL: 'http://127.0.0.1:3141' });
  try {
    const tab = await outsider.newPage();
    await tab.goto('/study/sources/' + sourceId);
    await expect(tab.getByRole('heading', { name: 'Sign in to Ward Rounds' })).toBeVisible();
    await expect(tab.locator('[data-captured-layout="source-review"]')).toHaveCount(0);
    await outsider.request.post('/api/session', {
      data: {
        email: 'source-outsider-' + randomUUID() + '@example.test',
        password: 'student-test-password',
      },
    });
    const response = await tab.goto('/study/sources/' + sourceId);
    await expectUnavailablePage(response);
    await expect(tab.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible();
    await expect(tab.getByText('Owner-only source heading', { exact: true })).toHaveCount(0);
    await expect(tab.getByText('Owner-only source body.', { exact: true })).toHaveCount(0);
  } finally {
    await outsider.close();
  }
});
