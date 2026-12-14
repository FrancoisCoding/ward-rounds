import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { captureWidths } from '../lib/skeleton-bones';
import { activityInputSchema } from '../lib/study-activities';
import { studySetSchema } from '../lib/study-contract';

const fixture = '/design-preview/skeletons';

test('builder and saved-work bones follow their real presentations in both sidebar states', async ({
  page,
}, info) => {
  const mutations: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) mutations.push(request.url());
  });
  const width = page.viewportSize()?.width ?? 1280;
  const frameWidth = captureWidths.filter((candidate) => candidate <= width).at(-1);
  for (const layout of [
    'materials',
    'source-review',
    'owner-quiz',
    'quiz-publication',
    'study-plan',
    'progress-history',
    'progress-results',
    'progress-charts',
    'quiz-library',
    'quiz-history',
    'vocabulary-library',
    'activity-cards',
  ]) {
    for (const sidebar of ['expanded', 'collapsed']) {
      const query = '?layout=' + layout + '&sidebar=' + sidebar;
      await page.goto(fixture + query);
      await page.evaluate(() => document.fonts.ready);
      const content = page.getByRole('main').locator('[data-capture-content]');
      const realHeight = await content.evaluate(
        (element) => element.getBoundingClientRect().height,
      );
      const cardSelector =
        layout === 'quiz-history'
          ? '.quiz-task-top [data-slot=button][data-variant=outline]'
          : layout === 'owner-quiz'
            ? 'section[aria-labelledby=quiz-preview-heading] ol > li'
            : layout === 'quiz-publication'
              ? 'section[aria-labelledby=preview-title]'
              : layout.startsWith('progress-')
                ? 'section[aria-label="Accuracy history"]'
                : layout === 'quiz-library'
                ? 'section.arcade-panel'
                : '[data-slot=card]';
      const rootBounds = await content.boundingBox();
      const cardBounds = await content.locator(cardSelector).first().boundingBox();
      expect(rootBounds).not.toBeNull();
      expect(cardBounds).not.toBeNull();
      await page.goto(fixture + query + '&loading=1');
      const loading = page.getByRole('main').locator('[data-captured-layout="' + layout + '"]');
      const frame = loading.locator('svg:visible');
      await expect(frame).toHaveCount(1);
      await expect(frame).toHaveAttribute('data-captured-width', String(frameWidth));
      const skeletonHeight = await frame.evaluate(
        (element) => element.getBoundingClientRect().height,
      );
      expect(Math.abs(realHeight - skeletonHeight), layout + ' ' + sidebar).toBeLessThan(
        Math.max(48, realHeight * 0.04),
      );
      const frameBounds = await frame.boundingBox();
      const containers = await frame.locator('.captured-bone-container').evaluateAll((elements) =>
        elements.map((element) => {
          const bounds = element.getBoundingClientRect();
          return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
        }),
      );
      if (rootBounds && cardBounds && frameBounds) {
        const matching = containers.some(
          (bone) =>
            Math.abs(bone.x - frameBounds.x - (cardBounds.x - rootBounds.x)) < 2 &&
            Math.abs(bone.y - frameBounds.y - (cardBounds.y - rootBounds.y)) < 48 &&
            Math.abs(bone.width - cardBounds.width) < 2 &&
            Math.abs(bone.height - cardBounds.height) < Math.max(32, cardBounds.height * 0.05),
        );
        expect(matching, layout + ' primary card geometry').toBe(true);
      }
      await expect(loading.getByRole('button')).toHaveCount(0);
      await expect(loading.getByRole('checkbox')).toHaveCount(0);
      await expect(loading).not.toContainText('Example');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: info.outputPath(layout + '-' + sidebar + '.png') });
    }
  }
  expect(mutations).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
});

test('vocabulary transitions from a whole builder to card-grid loading without enabling placeholder inputs', async ({
  page,
}) => {
  await page.request.post('/api/session', {
    data: {
      email: 'builder-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
  const created = await page.request.post('/api/study-sets', { data: { title: 'Builder course' } });
  const course = studySetSchema.parse(await created.json());
  await page.request.post('/api/study-sets/' + course.id, {
    multipart: { title: 'Builder notes', text: 'Assess a change from baseline.' },
  });
  let releaseMaterials: () => void = () => {};
  let releaseCards: () => void = () => {};
  const materials = new Promise<void>((resolve) => {
    releaseMaterials = resolve;
  });
  const cards = new Promise<void>((resolve) => {
    releaseCards = resolve;
  });
  const submissions: string[][] = [];
  await page.route('**/api/study-sets/' + course.id, async (route) => {
    await materials;
    await route.continue();
  });
  await page.route('**/api/study-sets/' + course.id + '/activities**', async (route) => {
    if (route.request().method() === 'POST') {
      const input = activityInputSchema.parse(route.request().postDataJSON());
      submissions.push(input.variants);
      return route.fulfill({ status: 202, json: { id: randomUUID() } });
    }
    await cards;
    await route.fulfill({ json: { items: [], hasMore: false } });
  });
  await page.goto('/study/sets/' + course.id + '/activities?kind=vocabulary');
  try {
    const loading = page.getByRole('status', { name: 'Loading vocabulary builder' });
    await expect(loading).toHaveAttribute('data-captured-layout', 'vocabulary-library');
    await expect(loading.locator('svg:visible')).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: 'Generate vocabulary', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText('Builder notes', { exact: true })).toHaveCount(0);
    releaseMaterials();
    await expect(
      page
        .getByRole('region', { name: 'Selected materials' })
        .getByText('Builder notes', { exact: true }),
    ).toBeVisible();
    const grid = page.getByRole('status', { name: 'Loading activities' });
    await expect(grid).toHaveAttribute('data-captured-layout', 'activity-cards');
    await expect(grid.locator('svg:visible')).toHaveCount(1);
    expect(submissions).toEqual([]);
    releaseCards();
    await expect(grid).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Definition → term', exact: true }).check();
    await page.getByRole('checkbox', { name: 'Fill in the blank', exact: true }).check();
    await page.getByRole('button', { name: 'Generate vocabulary', exact: true }).click();
    await expect.poll(() => submissions).toEqual([['basic', 'reverse', 'cloze']]);
  } finally {
    releaseMaterials();
    releaseCards();
  }
});

test('quiz history loads with captured rows while the real builder remains usable', async ({
  page,
}) => {
  await page.request.post('/api/session', {
    data: {
      email: 'quiz-bones-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Quiz builder course' },
  });
  const course = studySetSchema.parse(await created.json());
  await page.request.post('/api/study-sets/' + course.id, {
    multipart: { title: 'Quiz source notes', text: 'Assess new cues before choosing an action.' },
  });
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/study-sets/' + course.id + '/quizzes', async (route) => {
    await waiting;
    await route.fulfill({ json: [] });
  });
  await page.goto('/study?view=quizzes&setId=' + course.id);
  try {
    await expect(page.getByRole('heading', { name: 'Build a practice quiz' })).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Selected materials' })
        .getByText('Quiz source notes', { exact: true }),
    ).toBeVisible();
    const loading = page.getByRole('status', { name: 'Loading quiz history' });
    await expect(loading).toHaveAttribute('data-captured-layout', 'quiz-history');
    await expect(loading.locator('svg:visible')).toHaveCount(1);
    await expect(loading.getByRole('button')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByText('Your quizzes will appear here.', { exact: true })).toBeVisible();
});

test('materials load inert source geometry, clear changed-course content, and recover a failed detail', async ({
  page,
}) => {
  await page.request.post('/api/session', {
    data: {
      email: 'material-bones-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
  const courses = [];
  for (const title of ['First material course', 'Second material course']) {
    const created = await page.request.post('/api/study-sets', { data: { title } });
    const course = studySetSchema.parse(await created.json());
    await page.request.post('/api/study-sets/' + course.id, {
      multipart: { title: title + ' notes', text: 'Compare assessment findings with baseline.' },
    });
    courses.push(course);
  }
  const [first, second] = courses;
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const writes: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/') && request.method() !== 'GET')
      writes.push(request.url());
  });
  await page.route('**/api/study-sets/' + first.id, async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto('/study?view=materials&setId=' + first.id);
  const loading = page.getByRole('status', { name: 'Loading study materials', exact: true });
  try {
    await expect(loading).toHaveAttribute('data-captured-layout', 'materials');
    await expect(loading.locator('svg:visible')).toHaveCount(1);
    await expect(loading.locator('input, button, a, summary')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: first.title + ' notes' })).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {
    release();
  }
  await expect(page.getByRole('checkbox', { name: first.title + ' notes' })).toBeChecked();
  await page.getByRole('button', { name: 'Add material', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add source', exact: true })).toBeVisible();
  let hasFailure = true;
  await page.route('**/api/study-sets/' + second.id, async (route) => {
    if (hasFailure)
      return route.fulfill({ status: 503, json: { error: 'Material detail unavailable.' } });
    return route.continue();
  });
  await page.goto('/study?view=materials&setId=' + second.id);
  await expect(
    page.getByRole('alert').filter({ hasText: 'Material detail unavailable.' }),
  ).toBeVisible();
  await expect(page.getByRole('checkbox', { name: first.title + ' notes' })).toHaveCount(0);
  await expect(loading).toHaveCount(0);
  hasFailure = false;
  await page.getByRole('button', { name: 'Reload study set', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: second.title + ' notes' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Add source', exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const layout of [
  'source-review',
  'owner-quiz',
  'quiz-publication',
  'study-plan',
  'progress-history',
  'progress-results',
  'progress-charts',
]) {
  test(layout + ' geometry fits narrow phones and intermediate widths', async ({ page }, info) => {
    const widths =
      info.project.name === 'phone'
        ? [320, 390, 640]
        : info.project.name === 'tablet'
          ? [1024]
          : [1440];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const sidebar of ['expanded', 'collapsed']) {
        const query = '?layout=' + layout + '&sidebar=' + sidebar;
        await page.goto(fixture + query);
        await page.evaluate(() => document.fonts.ready);
        const content = page.getByRole('main').locator('[data-capture-content]');
        const height = await content.evaluate((element) => element.getBoundingClientRect().height);
        await page.goto(fixture + query + '&loading=1');
        const loading = page.getByRole('status', {
          name:
            layout === 'source-review'
              ? 'Loading source'
              : layout === 'study-plan' || layout.startsWith('progress-')
                ? 'Loading progress layout'
                : 'Loading quiz details',
          exact: true,
        });
        const frame = loading.locator('svg:visible');
        await expect(frame).toHaveAttribute('data-captured-width', String(width));
        const skeletonHeight = await frame.evaluate(
          (element) => element.getBoundingClientRect().height,
        );
        expect(Math.abs(height - skeletonHeight)).toBeLessThan(Math.max(32, height * 0.04));
        await expect(loading.locator('a, button, input')).toHaveCount(0);
        await expect(loading).not.toContainText('Example');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        if (width === 320 || width === 1440)
          await page.screenshot({
            path: info.outputPath(layout + '-' + width + '-' + sidebar + '.png'),
          });
      }
    }
  });
}
