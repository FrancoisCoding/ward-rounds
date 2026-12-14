import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const provider = 'http://127.0.0.1:3139/test/gate?key=';
async function gate(request: APIRequestContext, key: string, fail = false) {
  const endpoint = provider + encodeURIComponent(key);
  expect((await request.put(endpoint, { data: { fail } })).ok()).toBe(true);
  return async () => {
    expect((await request.delete(endpoint)).ok()).toBe(true);
  };
}
async function signIn(page: Page) {
  const email = 'loading-' + randomUUID() + '@example.test';
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email,
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  return email;
}
async function course(page: Page) {
  await signIn(page);
  const response = await page.request.post('/api/study-sets', {
    data: { title: 'Private course' },
  });
  const { id } = z.object({ id: z.uuid() }).parse(await response.json());
  const note = await page.request.post('/api/study-sets/' + id, {
    multipart: { title: 'Private lecture', text: 'Assess changes from baseline.' },
  });
  expect(note.ok()).toBe(true);
  const source = z.object({ id: z.uuid() }).parse(await note.json());
  return { id, sourceId: source.id };
}
async function assertLoading(page: Page, label: string, minimumHeight = 200) {
  const status = page.getByRole('status', { name: label, exact: true });
  await expect(status).toBeVisible();
  await expect(status.locator('[data-slot=skeleton]:visible').first()).toBeVisible();
  await expect(status.getByRole('button')).toHaveCount(0);
  await expect
    .poll(() => status.evaluate((element) => element.getBoundingClientRect().height))
    .toBeGreaterThan(minimumHeight);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  return status;
}

test('layout waits stream a safe skeleton before authenticated Study and Discovery content', async ({
  page,
  request,
}, info) => {
  const email = await signIn(page);
  for (const route of ['/study', '/discover']) {
    const release = await gate(request, 'layout:' + email);
    try {
      await page.goto(route, { waitUntil: 'commit' });
      await assertLoading(page, 'Opening your study space');
      await expect(
        page.getByRole('button', { name: /Account menu for/, includeHidden: true }),
      ).toHaveCount(0);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect
        .poll(() =>
          page
            .getByRole('contentinfo')
            .evaluate((element) => element.getBoundingClientRect().top / innerHeight),
        )
        .toBeGreaterThan(0.75);
      const accessibility = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      expect(accessibility.violations).toEqual([]);
      await page.screenshot({
        path: info.outputPath(route.slice(1) + '-layout-loading.png'),
        fullPage: true,
      });
    } finally {
      await release();
    }
    await expect(
      page.getByRole('heading', {
        name: route === '/study' ? 'Study library' : 'Discover quizzes',
        exact: true,
      }),
    ).toBeVisible();
  }
});

test('source and discovery server waits show skeletons and source failures offer a safe retry', async ({
  page,
  request,
}) => {
  const set = await course(page);
  const sourceKey = 'source:' + set.sourceId;
  await page.goto('/study?view=materials&setId=' + set.id);
  await page.getByText('1 source section', { exact: true }).click();
  const openSource = page.getByRole('link', { name: 'Open source', exact: true });
  await expect(openSource).toBeVisible();
  let release = await gate(request, sourceKey);
  try {
    await openSource.click();
    await assertLoading(page, 'Loading source');
    await expect(page.getByRole('status', { name: 'Loading source', exact: true })).toHaveAttribute(
      'data-captured-layout',
      'source-review',
    );
    await expect(page.getByRole('heading', { name: 'Private lecture', exact: true })).toHaveCount(
      0,
    );
  } finally {
    await release();
  }
  await expect(page.getByRole('heading', { name: 'Private lecture', exact: true })).toBeVisible();

  release = await gate(request, sourceKey, true);
  try {
    await page.reload({ waitUntil: 'commit' });
    await assertLoading(page, 'Loading source');
    await expect(page.getByRole('status', { name: 'Loading source', exact: true })).toHaveAttribute(
      'data-captured-layout',
      'source-review',
    );
    await request.delete(provider + encodeURIComponent(sourceKey));
  } finally {
    await release();
  }
  await expect(
    page.getByRole('heading', { name: 'This page could not load', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Private lecture', exact: true })).toBeVisible();

  const query = 'wait-' + randomUUID();
  release = await gate(request, 'discovery:' + query);
  try {
    await page.goto('/discover?q=' + query, { waitUntil: 'commit' });
    await assertLoading(page, 'Loading quizzes');
  } finally {
    await release();
  }
  await expect(page.getByRole('heading', { name: 'No quizzes found', exact: true })).toBeVisible();
  const quizId = randomUUID();
  expect(
    (
      await request.put('http://127.0.0.1:3139/test/publication', {
        data: {
          quizId,
          publication: {
            status: { id: 1, privateRevision: 0, displayName: 'Study club' },
            listing: {
              title: 'Public waiting quiz',
              description: '',
              topic: '',
              tags: [],
              questionCount: 2,
              difficulty: 'easy',
              displayName: 'Study club',
            },
          },
        },
      })
    ).ok(),
  ).toBe(true);
  release = await gate(request, 'public:' + quizId);
  try {
    await page.goto('/quizzes/' + quizId, { waitUntil: 'commit' });
    await assertLoading(page, 'Loading published quiz');
  } finally {
    await release();
  }
  await expect(
    page.getByRole('heading', { name: 'Public waiting quiz', exact: true }),
  ).toBeVisible();
});

test('client data waits reserve content and failed details can be retried without stale data', async ({
  page,
}, info) => {
  const { id: setId } = await course(page);
  const quizId = randomUUID();
  const activityId = randomUUID();
  const cases = [
    {
      path: '/study/sets/' + setId + '/quizzes/' + quizId,
      api: '**/api/study-sets/' + setId + '/quizzes/' + quizId,
      label: 'Opening quiz',
      retry: 'Reload quiz',
    },
    {
      path: '/study/sets/' + setId + '/plan',
      api: '**/api/study-sets/' + setId + '/plan?*',
      label: 'Loading your study plan',
      retry: 'Reload study plan',
    },
    {
      path: '/study/sets/' + setId + '/activities?kind=vocabulary',
      api: '**/api/study-sets/' + setId + '/activities?*',
      label: 'Loading activities',
      retry: 'Reload activities',
    },
    {
      path: '/study/activities/' + activityId,
      api: '**/api/study-activities/' + activityId + '?*',
      label: 'Loading study activity',
      retry: 'Reload activity',
    },
  ];
  for (const item of cases) {
    const waiting = Promise.withResolvers<void>();
    let reads = 0;
    await page.route(item.api, async (route) => {
      reads += 1;
      await waiting.promise;
      await route.fulfill({ status: 503, json: { error: 'Temporary study data interruption.' } });
    });
    try {
      await page.goto(item.path);
      const status = await assertLoading(
        page,
        item.label,
        item.label === 'Loading activities' ? 150 : 200,
      );
      await expect(status).not.toContainText('Private lecture');
      if (item.label === 'Loading your study plan')
        await expect(status).toHaveAttribute('data-captured-layout', 'study-plan');
      if (item.label === 'Opening quiz') {
        await expect(status).toHaveAttribute('data-captured-layout', 'owner-quiz');
        await page.screenshot({
          path: info.outputPath('quiz-details-loading.png'),
          fullPage: true,
        });
      }
    } finally {
      waiting.resolve();
    }
    await expect(
      page.getByRole('alert').filter({ hasText: 'Temporary study data interruption.' }),
    ).toBeVisible();
    await page.getByRole('button', { name: item.retry, exact: true }).click();
    await expect.poll(() => reads).toBe(2);
    await expect(page.getByRole('button', { name: item.retry, exact: true })).toBeVisible();
    await page.unroute(item.api);
  }
});

test('paper controls, mint menus, and keyboard focus stay consistent on public and signed-in screens', async ({
  page,
}, info) => {
  await page.goto('/study');
  const email = page.getByRole('textbox', { name: 'Email', exact: true });
  await expect(email).toBeVisible();
  const paper = await email.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(paper).toBe('rgb(24, 27, 54)');
  expect((await email.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await email.focus();
  await expect(email).toBeFocused();
  expect(await email.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none');
  const google = page.getByRole('button', { name: 'Continue with Google', exact: true });
  expect(await google.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({ path: info.outputPath('paper-sign-in-controls.png'), fullPage: true });
  await page.goto('/discover');
  const difficulty = page.getByRole('combobox', { name: 'Difficulty', exact: true });
  expect(await difficulty.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
    paper,
  );
  expect((await difficulty.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(
    await difficulty
      .locator('option')
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe(paper);
  await difficulty.selectOption('medium');
  await expect(difficulty).toHaveValue('medium');
  await signIn(page);
  await page.goto('/study');
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await page.getByRole('button', { name: /Account menu for/ }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(paper);
  await menu.getByRole('menuitem', { name: 'Sign out', exact: true }).focus();
  await expect(menu.getByRole('menuitem', { name: 'Sign out', exact: true })).toBeFocused();
  expect(
    await menu
      .getByRole('menuitem')
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe('rgb(35, 39, 80)');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('publication waits reserve review and sharing geometry without exposing data or publishing', async ({
  page,
  request,
}) => {
  const { id: setId } = await course(page);
  await page.goto('/study?view=quizzes&setId=' + setId);
  await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
  await page.getByRole('link', { name: 'Open quiz', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Preview for publication', exact: true }),
  ).toBeVisible();
  const quizId = new URL(page.url()).pathname.split('/').at(-1);
  if (!quizId) throw new Error('Missing quiz identity.');
  const key = 'publication-preview:' + quizId;
  const publicationUrl = page.url() + '/publication';
  let release = await gate(request, key);
  const writes: string[] = [];
  page.on('request', (entry) => {
    if (new URL(entry.url()).pathname.startsWith('/api/') && entry.method() !== 'GET')
      writes.push(entry.url());
  });
  try {
    await page.goto(publicationUrl, { waitUntil: 'commit' });
    const loading = page.getByRole('status', { name: 'Loading publication preview', exact: true });
    await expect(loading).toHaveAttribute('data-captured-layout', 'quiz-publication');
    await expect(loading.locator('svg:visible')).toHaveCount(1);
    await expect(loading.locator('input, button, a, form')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Questions and feedback' })).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {
    await release();
  }
  await expect(
    page.getByRole('heading', { name: 'Publication preview', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish quiz', exact: true })).toBeDisabled();
  for (const checkbox of await page.getByRole('checkbox').all())
    await expect(checkbox).not.toBeChecked();
  release = await gate(request, key, true);
  try {
    await page.reload({ waitUntil: 'commit' });
    await expect(
      page.getByRole('status', { name: 'Loading publication preview', exact: true }),
    ).toHaveAttribute('data-captured-layout', 'quiz-publication');
  } finally {
    await release();
  }
  await expect(page.getByRole('heading', { name: 'This page could not load' })).toBeVisible();
  await page.goto(publicationUrl);
  await expect(page.getByRole('heading', { name: 'Sharing controls', exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});
