import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { studySetSchema } from '../lib/study-contract';
import type { TProgressHistory, THistoryCohort } from '../lib/progress-history';

const quizId = '60000000-0000-4000-8000-000000000001';
const now = Date.parse('2030-06-15T12:00:00Z');
function cohort(
  revision: number,
  timed: boolean,
  scoringVersion: 0 | 1,
  count: number,
): THistoryCohort {
  return {
    key: [revision, 0, 5, Number(timed), scoringVersion].join(':'),
    revision,
    questionStart: 0,
    questionCount: 5,
    timed,
    scoringVersion,
    results: Array.from({ length: count }, (_, index) => ({
      id: randomUUID(),
      completedAt: new Date(now - (count - index) * 86_400_000).toISOString(),
      accuracy: 60 + index * 5,
      points: scoringVersion === 0 ? null : 300 + index * 25,
    })),
  };
}

test('history separates comparison contexts, supports keyboard charts, and lists the complete window', async ({
  page,
}, info) => {
  const signedIn = await page.request.post('/api/session', {
    data: {
      email: `history-${randomUUID()}@example.test`,
      password: 'student-test-password',
    },
  });
  expect(signedIn.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Cardiac exam' } });
  const course = studySetSchema.parse(await created.json());
  await page.route(`**/api/study-sets/${course.id}/plan?**`, (route) =>
    route.fulfill({
      json: {
        title: course.title,
        examDate: null,
        topics: [],
        skills: [],
        tasks: [],
      },
    }),
  );
  let shouldFail = false;
  await page.route(`**/api/study-sets/${course.id}/history?**`, (route) => {
    if (shouldFail)
      return route.fulfill({ status: 503, json: { error: 'Could not load practice history.' } });
    const days = Number(new URL(route.request().url()).searchParams.get('days'));
    const data: TProgressHistory = {
      days: days === 7 ? 7 : days === 90 ? 90 : 30,
      from: new Date(now - days * 86_400_000).toISOString(),
      to: new Date(now).toISOString(),
      selectedQuizId: quizId,
      quizzes: [
        { id: quizId, title: 'Cardiac practice', difficulty: 'medium', currentRevision: 1 },
      ],
      cohorts: [
        ...(days === 7 ? [] : [cohort(1, true, 1, 8)]),
        { ...cohort(1, true, 1, 2), key: '1:5:3:1:1', questionStart: 5, questionCount: 3 },
        cohort(1, false, 1, 1),
        cohort(0, true, 0, 2),
      ],
    };
    return route.fulfill({ json: data });
  });
  await page.goto('/study/sets/' + course.id + '/plan');
  const history = page.getByRole('region', { name: 'Practice history' });
  await expect(history.getByRole('button', { name: '30 days', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    history.getByText('8 comparable completed attempts.', { exact: false }),
  ).toBeVisible();
  await expect(history.getByRole('region', { name: 'Accuracy history' })).toBeVisible();
  await expect(history.getByRole('region', { name: 'Game points history' })).toBeVisible();
  await history.getByText('View results table', { exact: true }).click();
  await expect(history.getByRole('row')).toHaveCount(9);
  await expect(history.getByRole('columnheader', { name: 'Accuracy (%)' })).toBeVisible();
  await expect(
    history.getByRole('columnheader', { name: 'Game points', exact: true }),
  ).toBeVisible();
  const chart = history
    .getByRole('region', { name: 'Accuracy history' })
    .locator('.recharts-surface');
  await chart.focus();
  await page.keyboard.press('ArrowRight');
  await expect(history.locator('.recharts-tooltip-wrapper').first()).toBeVisible();
  await expect(history.locator('.recharts-tooltip-wrapper').first()).toContainText('Accuracy');
  if (info.project.name !== 'desktop') {
    await history
      .getByRole('region', { name: 'Accuracy history' })
      .locator('.recharts-line-dot')
      .last()
      .tap();
    await expect(history.locator('.recharts-tooltip-wrapper').first()).toBeVisible();
  }
  await page.screenshot({
    path: 'test-results/history-' + info.project.name + '.png',
    fullPage: true,
  });
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await history.getByRole('combobox', { name: 'Ward and scoring rules' }).selectOption('1:5:3:1:1');
  await expect(history.getByRole('row')).toHaveCount(3);
  await history.getByRole('combobox', { name: 'Ward and scoring rules' }).selectOption('1:0:5:1:1');
  await expect(history.getByRole('row')).toHaveCount(9);
  await history.getByRole('combobox', { name: 'Timing', exact: true }).selectOption('untimed');
  await expect(history.getByText("One result isn't a trend.", { exact: false })).toBeVisible();
  await expect(history.getByRole('row')).toHaveCount(2);
  await history.getByRole('combobox', { name: 'Revision', exact: true }).selectOption('0');
  await expect(
    history.getByText('No completed scored attempts match these filters.', { exact: false }),
  ).toBeVisible();
  await history.getByRole('combobox', { name: 'Timing', exact: true }).selectOption('timed');
  await expect(
    history.getByText('This scoring version saved accuracy only.', { exact: false }),
  ).toBeVisible();
  await history.getByText('View results table', { exact: true }).click();
  await expect(history.getByRole('cell', { name: 'Not recorded', exact: true })).toHaveCount(2);
  await history.getByRole('combobox', { name: 'Revision', exact: true }).selectOption('1');
  await history.getByRole('button', { name: '7 days', exact: true }).click();
  await expect(
    history.getByText('No completed scored attempts match these filters.', { exact: false }),
  ).toBeVisible();
  await history.getByRole('button', { name: '90 days', exact: true }).click();
  await expect(page).toHaveURL(/historyDays=90/);
  await page.reload();
  await expect(history.getByRole('button', { name: '90 days', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    history.getByText('8 comparable completed attempts.', { exact: false }),
  ).toBeVisible();
  shouldFail = true;
  await history.getByRole('button', { name: '30 days', exact: true }).click();
  await expect(history.getByRole('alert')).toContainText('Could not load practice history.');
  shouldFail = false;
  await history.getByRole('button', { name: 'Retry history' }).click();
  await expect(
    history.getByText('8 comparable completed attempts.', { exact: false }),
  ).toBeVisible();
  await page.unroute(`**/api/study-sets/${course.id}/history?**`);
  await page.route(`**/api/study-sets/${course.id}/history?**`, (route) =>
    route.fulfill({
      json: {
        days: 30,
        from: new Date(now - 30 * 86_400_000).toISOString(),
        to: new Date(now).toISOString(),
        quizzes: [],
        selectedQuizId: null,
        cohorts: [],
      },
    }),
  );
  await page.goto('/study/sets/' + course.id + '/plan');
  await expect(
    history.getByRole('heading', { name: 'Your practice history starts here' }),
  ).toBeVisible();
  await expect(history.getByRole('link', { name: 'Open quizzes' })).toHaveAttribute(
    'href',
    '/study?view=quizzes&setId=' + course.id,
  );
});

test('history validates windows and requires a private account', async ({ request }) => {
  const path = '/api/study-sets/' + randomUUID() + '/history';
  const denied = await request.get(path + '?days=30');
  expect(denied.status()).toBe(401);
  expect(denied.headers()['cache-control']).toContain('private');
  expect(denied.headers()['cache-control']).toContain('no-store');
  expect((await request.get(path + '?days=14')).status()).toBe(400);
  expect((await request.get(path + '?quizId=invalid')).status()).toBe(400);
});
