import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { studySetSchema } from '../lib/study-contract';
import type { IStudyPlan } from '../lib/study-plan';
import type { TProgressHistory } from '../lib/progress-history';

async function signIn(page: Page) {
  await page.request.post('/api/session', {
    data: {
      email: 'progress-bones-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
}
async function course(page: Page, title: string) {
  return studySetSchema.parse(
    await (await page.request.post('/api/study-sets', { data: { title } })).json(),
  );
}
function plan(title: string, examDate: string | null = null): IStudyPlan {
  return {
    title: title + ' plan',
    examDate,
    topics: [],
    skills: [],
    tasks: [
      {
        title: title + ' task',
        description: 'Review selected material.',
        quizId: null,
        date: null,
      },
    ],
  };
}
function history(title: string): TProgressHistory {
  const quizId = randomUUID();
  return {
    days: 30,
    from: '2026-01-01T12:00:00Z',
    to: '2026-01-31T12:00:00Z',
    selectedQuizId: quizId,
    quizzes: [{ id: quizId, title: title + ' quiz', difficulty: 'medium', currentRevision: 0 }],
    cohorts: [
      {
        key: '0:0:5:1:1',
        revision: 0,
        questionStart: 0,
        questionCount: 5,
        timed: true,
        scoringVersion: 1,
        results: [
          { id: randomUUID(), completedAt: '2026-01-20T12:00:00Z', accuracy: 80, points: 500 },
        ],
      },
    ],
  };
}

test('plan and history load independently, then changed filters reserve matching results without writes', async ({
  page,
}) => {
  await signIn(page);
  const set = await course(page, 'Independent progress');
  const savedHistory = history(set.title);
  const planWait = Promise.withResolvers<void>();
  const historyWait = Promise.withResolvers<void>();
  const filterWait = Promise.withResolvers<void>();
  const writes: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/') && request.method() !== 'GET')
      writes.push(request.url());
  });
  await page.route('**/api/study-sets/' + set.id + '/plan?**', async (route) => {
    await planWait.promise;
    await route.fulfill({ json: plan(set.title) });
  });
  await page.route('**/api/study-sets/' + set.id + '/history?**', async (route) => {
    const isFilter = new URL(route.request().url()).searchParams.get('days') === '7';
    await (isFilter ? filterWait.promise : historyWait.promise);
    await route.fulfill({ json: { ...savedHistory, days: isFilter ? 7 : 30 } });
  });
  await page.goto('/study/sets/' + set.id + '/plan');
  try {
    for (const [label, layout] of [
      ['Loading your study plan', 'study-plan'],
      ['Loading practice history', 'progress-history'],
    ]) {
      const loading = page.getByRole('status', { name: label, exact: true });
      await expect(loading).toHaveAttribute('data-captured-layout', layout);
      await expect(loading.locator('svg:visible')).toHaveCount(1);
      await expect(loading.locator('input, button, a, select')).toHaveCount(0);
    }
    await expect(page.getByLabel('Exam date (optional)', { exact: true })).toHaveCount(0);
    expect(writes).toEqual([]);
    historyWait.resolve();
    const region = page.getByRole('region', { name: 'Practice history' });
    await expect(region.getByRole('combobox', { name: 'Quiz', exact: true })).toBeVisible();
    await expect(
      page.getByRole('status', { name: 'Loading your study plan', exact: true }),
    ).toBeVisible();
    await region.getByRole('button', { name: '7 days', exact: true }).click();
    const results = region.getByRole('status', { name: 'Loading selected history', exact: true });
    await expect(results).toHaveAttribute('data-captured-layout', 'progress-results');
    await expect(results.locator('svg:visible')).toHaveCount(1);
    await expect(results.locator('a, button, input')).toHaveCount(0);
    filterWait.resolve();
    await expect(results).toHaveCount(0);
    planWait.resolve();
    await expect(
      page.getByRole('heading', { name: set.title + ' task', exact: true }),
    ).toBeVisible();
    expect(writes).toEqual([]);
  } finally {
    planWait.resolve();
    historyWait.resolve();
    filterWait.resolve();
  }
});

test('same-course refresh failures retain the confirmed plan and exam-date draft and can be retried', async ({
  page,
}) => {
  await signIn(page);
  const set = await course(page, 'Retained progress');
  const refresh = Promise.withResolvers<void>();
  let reads = 0;
  let hasRefreshFailure = true;
  let examDate: string | null = null;
  const writes: string[] = [];
  await page.route('**/api/study-sets/' + set.id + '/history?**', (route) =>
    route.fulfill({ json: history(set.title) }),
  );
  await page.route('**/api/study-sets/' + set.id + '/plan**', async (route) => {
    if (route.request().method() === 'PATCH') {
      examDate = '2030-07-01';
      writes.push(route.request().postData() ?? '');
      return route.fulfill({ json: { examDate } });
    }
    reads += 1;
    if (reads > 1 && hasRefreshFailure) {
      await refresh.promise;
      return route.fulfill({ status: 503, json: { error: 'Could not refresh this plan.' } });
    }
    return route.fulfill({ json: plan(set.title, examDate) });
  });
  await page.goto('/study/sets/' + set.id + '/plan');
  const date = page.getByLabel('Exam date (optional)', { exact: true });
  await date.fill('2030-07-01');
  await page.getByRole('button', { name: 'Save date', exact: true }).click();
  try {
    await expect.poll(() => reads).toBe(2);
    await expect(date).toHaveValue('2030-07-01');
    await expect(
      page.getByRole('heading', { name: set.title + ' task', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('status', { name: 'Loading your study plan', exact: true }),
    ).toHaveCount(0);
    refresh.resolve();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Could not refresh this plan.' }),
    ).toBeVisible();
    await expect(date).toHaveValue('2030-07-01');
    hasRefreshFailure = false;
    await page.getByRole('button', { name: 'Reload study plan', exact: true }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Could not refresh this plan.' }),
    ).toHaveCount(0);
    await expect(date).toHaveValue('2030-07-01');
    expect(writes).toEqual([JSON.stringify({ examDate: '2030-07-01' })]);
  } finally {
    refresh.resolve();
  }
});

test('switching courses clears old history and unsaved dates and recovers unavailable new plan data', async ({
  page,
}) => {
  await signIn(page);
  const first = await course(page, 'First progress course');
  const second = await course(page, 'Second progress course');
  const wait = Promise.withResolvers<void>();
  let hasFailure = true;
  await page.route('**/api/study-sets/' + first.id + '/plan?**', (route) =>
    route.fulfill({ json: plan(first.title) }),
  );
  await page.route('**/api/study-sets/' + first.id + '/history?**', (route) =>
    route.fulfill({ json: history(first.title) }),
  );
  await page.route('**/api/study-sets/' + second.id + '/plan?**', async (route) => {
    await wait.promise;
    return route.fulfill(
      hasFailure
        ? { status: 503, json: { error: 'New plan unavailable.' } }
        : { json: plan(second.title) },
    );
  });
  await page.route('**/api/study-sets/' + second.id + '/history?**', async (route) => {
    await wait.promise;
    return route.fulfill({ json: history(second.title) });
  });
  await page.goto('/study/sets/' + first.id + '/plan');
  await page.getByLabel('Exam date (optional)', { exact: true }).fill('2030-08-01');
  await expect(page.getByRole('combobox', { name: 'Quiz', exact: true })).toContainText(
    first.title + ' quiz',
  );
  if ((page.viewportSize()?.width ?? 1440) < 1024)
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await page.getByRole('combobox', { name: 'Study set', exact: true }).click();
  await page.getByRole('option', { name: second.title, exact: true }).click();
  try {
    await expect(page).toHaveURL(new RegExp('/study/sets/' + second.id + '/plan'));
    await expect(
      page.getByRole('status', { name: 'Loading practice history', exact: true }),
    ).toHaveAttribute('data-captured-layout', 'progress-history');
    await expect(
      page.getByRole('status', { name: 'Loading your study plan', exact: true }),
    ).toHaveAttribute('data-captured-layout', 'study-plan');
    await expect(page.getByLabel('Exam date (optional)', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Quiz', exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: first.title + ' task', exact: true }),
    ).toHaveCount(0);
    wait.resolve();
    await expect(
      page.getByRole('alert').filter({ hasText: 'New plan unavailable.' }),
    ).toBeVisible();
    hasFailure = false;
    await page.getByRole('button', { name: 'Reload study plan', exact: true }).click();
    await expect(page.getByLabel('Exam date (optional)', { exact: true })).toHaveValue('');
    await expect(
      page.getByRole('heading', { name: second.title + ' task', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Quiz', exact: true })).toContainText(
      second.title + ' quiz',
    );
  } finally {
    wait.resolve();
  }
});
