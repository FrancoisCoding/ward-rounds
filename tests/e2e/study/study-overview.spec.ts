import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { studySetSchema } from '../../../lib/study-contract';
import type { TStudyOverview } from '../../../lib/study-overview';

test('overview prioritizes saved wards, due vocabulary, and ready quizzes with truthful fallbacks', async ({
  page,
  request,
}, info) => {
  const missing = await request.get('/api/study-sets/' + randomUUID() + '/overview');
  expect(missing.status()).toBe(401);
  expect(missing.headers()['cache-control']).toContain('no-store');
  expect((await request.get('/api/study-sets/invalid/overview')).status()).toBe(404);
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: `overview-${randomUUID()}@example.test`,
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Assessment exam' },
  });
  const course = studySetSchema.parse(await created.json());
  const quizId = randomUUID();
  const attemptId = randomUUID();
  const deckId = randomUUID();
  const sourceId = randomUUID();
  const now = new Date().toISOString();
  const data: TStudyOverview = {
    hasMaterials: true,
    resume: {
      id: attemptId,
      quizId,
      title: 'Assessment ward',
      answeredQuestions: 2,
      questionCount: 5,
      revision: 1,
      startedAt: now,
    },
    dueDecks: [{ id: deckId, title: 'Assessment vocabulary', due: 7 }],
    readyQuiz: { id: quizId, title: 'Ready assessment quiz' },
    recent: [
      { id: quizId, title: 'Ready assessment quiz', kind: 'quiz', createdAt: now },
      { id: deckId, title: 'Assessment vocabulary', kind: 'vocabulary', createdAt: now },
      { id: sourceId, title: 'Assessment lecture notes', kind: 'source', createdAt: now },
    ],
  };
  let hasFailed = false;
  let writes = 0;
  await page.route('**/api/quiz-attempts/**', (route) => {
    if (route.request().method() !== 'GET') writes++;
    return route.fulfill({ status: 404, json: { error: 'Fixture attempt not opened.' } });
  });
  await page.route(`**/api/study-sets/${course.id}/overview`, (route) =>
    route.fulfill(
      hasFailed ? { status: 503, json: { error: 'Could not load saved work.' } } : { json: data },
    ),
  );
  await page.route(`**/api/study-sets/${course.id}/plan?**`, (route) =>
    route.fulfill({
      json: {
        title: course.title,
        examDate: null,
        topics: [],
        skills: [],
        tasks: [
          {
            title: 'Duplicate due deck',
            description: 'Due review',
            activityId: deckId,
            quizId: null,
            date: null,
          },
        ],
      },
    }),
  );
  const url = '/study?view=overview&setId=' + course.id;
  await page.goto(url);
  const primary = page.getByRole('region', { name: 'Continue your saved ward' });
  await expect(primary.getByText('2 of 5 responses saved · Revision 2')).toBeVisible();
  const resume = primary.getByRole('link', { name: 'Resume ward' });
  await expect(resume).toHaveAttribute('href', `/solo?quizId=${quizId}&attempt=${attemptId}`);
  await expect(page.getByRole('link', { name: 'Duplicate due deck Due review' })).toHaveCount(0);
  const recent = page.getByRole('region', { name: 'Recent saved work' });
  await expect(recent.getByRole('link', { name: /Assessment lecture notes/ })).toHaveAttribute(
    'href',
    '/study/sources/' + sourceId,
  );
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/study-overview-' + info.project.name + '.png',
    fullPage: true,
  });
  await resume.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/solo?quizId=${quizId}&attempt=${attemptId}`);
  expect(writes).toBe(0);
  data.resume = null;
  await page.goto(url);
  await expect(
    page.getByRole('link', { name: 'Review due vocabulary', exact: true }),
  ).toHaveAttribute('href', '/study/activities/' + deckId);
  data.dueDecks = [];
  await page.reload();
  await expect(page.getByRole('link', { name: 'Practice a saved quiz' })).toHaveAttribute(
    'href',
    '/solo?quizId=' + quizId,
  );
  data.readyQuiz = null;
  await page.reload();
  await expect(page.getByRole('link', { name: 'Build a quiz', exact: true })).toHaveAttribute(
    'href',
    '/study?view=quizzes&setId=' + course.id,
  );
  data.hasMaterials = false;
  data.recent = [];
  await page.reload();
  await expect(page.getByRole('link', { name: 'Add study material', exact: true })).toHaveAttribute(
    'href',
    '/study?view=materials&setId=' + course.id,
  );
  await expect(
    page.getByText('Your saved sources, quizzes, and vocabulary decks will appear here.'),
  ).toBeVisible();
  hasFailed = true;
  await page.reload();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not load saved work.' }),
  ).toBeVisible();
  hasFailed = false;
  await page.getByRole('button', { name: 'Retry saved work' }).click();
  await expect(page.getByRole('link', { name: 'Add study material', exact: true })).toBeVisible();
  data.dueDecks = [{ id: deckId, title: 'Assessment'.repeat(20), due: 7 }];
  await page.reload();
  await expect(page.getByRole('link', { name: 'Review due vocabulary', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
