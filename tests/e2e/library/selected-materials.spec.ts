import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { setDetailsSchema, sourceSelectionSchema, studySetSchema } from '../../../lib/study-contract';

async function navigateStudy(page: Page, name: string) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await page
    .getByRole('navigation', { name: 'Study navigation', exact: true })
    .getByRole('link', { name, exact: true })
    .click();
}

test('builders share confirmed materials, block pending or failed writes, and retry the exact selection', async ({
  page,
}, info) => {
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: `materials-${randomUUID()}@example.test`,
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Assessment course' },
  });
  const course = studySetSchema.parse(await created.json());
  for (const title of ['Assessment lecture', 'Care planning notes']) {
    expect(
      (
        await page.request.post('/api/study-sets/' + course.id, {
          multipart: {
            title,
            text: 'Assess new findings and compare with baseline before choosing care.',
          },
        })
      ).ok(),
    ).toBe(true);
  }
  const detail = setDetailsSchema.parse(
    await (await page.request.get('/api/study-sets/' + course.id)).json(),
  );
  const first = detail.study_sources[0];
  const second = detail.study_sources[1];
  const quizUrl = '/study?view=quizzes&setId=' + course.id;
  const vocabularyUrl = '/study/sets/' + course.id + '/activities?kind=vocabulary';
  const inputs: { kind: string; ids: string[] }[] = [];
  let shouldHoldGeneration = false;
  let releaseGeneration: () => void = () => {};
  const generationWaiting = new Promise<void>((resolve) => {
    releaseGeneration = resolve;
  });
  for (const kind of ['quizzes', 'activities']) {
    await page.route('**/api/study-sets/' + course.id + '/' + kind + '**', async (route) => {
      if (route.request().method() === 'POST') {
        const current = setDetailsSchema.parse(
          await (await page.request.get('/api/study-sets/' + course.id)).json(),
        );
        inputs.push({
          kind,
          ids: current.study_sources
            .filter((source) => source.is_selected)
            .map((source) => source.id),
        });
        if (shouldHoldGeneration) await generationWaiting;
        return route.fulfill({ status: 202, json: { id: randomUUID() } });
      }
      return route.fulfill({ json: kind === 'quizzes' ? [] : { items: [], hasMore: false } });
    });
  }
  let hasFailed = true;
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const writes: { id: string; is_selected: boolean }[] = [];
  await page.route('**/api/study-sets/' + course.id, async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    writes.push(sourceSelectionSchema.parse(route.request().postDataJSON()));
    if (hasFailed) {
      await waiting;
      return route.fulfill({ status: 503, json: { error: 'Could not save the selection.' } });
    }
    return route.continue();
  });
  await page.goto(quizUrl);
  const selected = page.getByRole('region', { name: 'Selected materials', exact: true });
  const generate = page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ });
  await expect(selected.getByRole('listitem')).toHaveText([
    'Assessment lecture',
    'Care planning notes',
  ]);
  await expect(generate).toBeEnabled();
  await selected.getByRole('button', { name: 'Change materials' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change materials', exact: true });
  try {
    await dialog.getByRole('checkbox', { name: first.title, exact: true }).uncheck();
    await expect(dialog.getByRole('checkbox', { name: first.title, exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(selected.getByRole('button', { name: 'Change materials' })).toBeFocused();
    await expect(generate).toBeDisabled();
    await expect(selected.getByRole('status')).toHaveText('Saving material selection…');
  } finally {
    release();
  }
  await expect(selected.getByRole('button', { name: 'Retry selection' })).toBeVisible();
  await expect(generate).toBeDisabled();
  expect(writes).toEqual([{ id: first.id, is_selected: false }]);
  await navigateStudy(page, 'Vocabulary');
  const vocabulary = page.getByRole('button', { name: 'Generate vocabulary', exact: true });
  await expect(vocabulary).toBeDisabled();
  await expect(selected.getByRole('button', { name: 'Retry selection' })).toBeVisible();
  hasFailed = false;
  await selected.getByRole('button', { name: 'Retry selection' }).click();
  await expect(selected.getByRole('listitem')).toHaveText([second.title]);
  await expect(vocabulary).toBeEnabled();
  expect(writes).toEqual([
    { id: first.id, is_selected: false },
    { id: first.id, is_selected: false },
  ]);
  await vocabulary.click();
  await expect.poll(() => inputs.length).toBe(1);
  expect(inputs[0]).toEqual({ kind: 'activities', ids: [second.id] });
  await selected.getByRole('button', { name: 'Change materials' }).click();
  await dialog.getByRole('checkbox', { name: first.title, exact: true }).check();
  await expect(dialog.getByRole('checkbox', { name: first.title, exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(selected.getByRole('listitem')).toHaveText([first.title, second.title]);
  await page.goto(quizUrl);
  await expect(selected.getByRole('listitem')).toHaveText([first.title, second.title]);
  await expect(generate).toBeEnabled();
  shouldHoldGeneration = true;
  await generate.click();
  await expect.poll(() => inputs.length).toBe(2);
  try {
    await navigateStudy(page, 'Vocabulary');
    await expect(vocabulary).toBeDisabled();
    await selected.getByRole('button', { name: 'Change materials' }).click();
    await expect(dialog.getByRole('checkbox', { name: first.title, exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
  } finally {
    releaseGeneration();
  }
  await expect(vocabulary).toBeEnabled();
  expect(inputs[1]).toEqual({ kind: 'quizzes', ids: [first.id, second.id] });
  expect(inputs[0].ids).toEqual([second.id]);
  await page.goto('/study?view=materials&setId=' + course.id);
  await expect(page.getByRole('checkbox', { name: first.title, exact: true })).toBeChecked();
  await page.getByRole('checkbox', { name: second.title, exact: true }).uncheck();
  await expect(page.getByText('1 selected for quiz generation')).toBeVisible();
  await page.goto(vocabularyUrl);
  await expect(selected.getByRole('listitem')).toHaveText([first.title]);
  await page.reload();
  await expect(selected.getByRole('listitem')).toHaveText([first.title]);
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
    path: 'test-results/builder-materials-' + info.project.name + '.png',
    fullPage: true,
  });
});

test('vocabulary waits for material loading and refuses empty, unreadable, or unavailable inputs', async ({
  page,
}) => {
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: `material-loading-${randomUUID()}@example.test`,
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Empty course' } });
  const course = studySetSchema.parse(await created.json());
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let hasFailed = false;
  let hasUnreadableSource = false;
  await page.route('**/api/study-sets/' + course.id, async (route) => {
    await waiting;
    if (hasFailed)
      return route.fulfill({ status: 503, json: { error: 'Materials are unavailable.' } });
    return route.fulfill({
      json: {
        ...course,
        study_sources: hasUnreadableSource
          ? [
              {
                id: randomUUID(),
                title: 'Scanned diagram',
                kind: 'image',
                is_selected: true,
                study_source_sections: [
                  { position: 1, label: 'Image', status: 'needs_visual_read', has_text: false },
                ],
              },
            ]
          : [],
      },
    });
  });
  await page.route('**/api/study-sets/' + course.id + '/activities**', (route) =>
    route.fulfill({ json: { items: [], hasMore: false } }),
  );
  await page.goto('/study/sets/' + course.id + '/activities?kind=vocabulary');
  const generate = page.getByRole('button', { name: 'Generate vocabulary', exact: true });
  try {
    await expect(page.getByRole('status', { name: 'Loading vocabulary builder' })).toBeVisible();
    await expect(generate).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole('link', { name: 'Add study material', exact: true })).toBeVisible();
  await expect(generate).toBeDisabled();
  hasUnreadableSource = true;
  await page.reload();
  await expect(
    page.getByRole('region', { name: 'Selected materials' }).getByRole('listitem'),
  ).toHaveText(['Scanned diagram']);
  await expect(generate).toBeDisabled();
  hasFailed = true;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Reload materials', exact: true })).toBeVisible();
  await expect(generate).toBeDisabled();
  hasFailed = false;
  hasUnreadableSource = false;
  await page.getByRole('button', { name: 'Reload materials', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Add study material', exact: true })).toBeVisible();
});


test('an explicit course remains usable while the course list is temporarily empty', async ({ page }) => {
  expect((await page.request.post('/api/session', { data: {
    email: `new-course-${randomUUID()}@example.test`, password: 'student-test-password',
  } })).ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Newly created course' } });
  const course = studySetSchema.parse(await created.json());
  expect((await page.request.post('/api/study-sets/' + course.id, {
    multipart: { title: 'New course notes', text: 'Assess the patient before choosing care.' },
  })).ok()).toBe(true);
  await page.route('**/api/study-sets', route => route.fulfill({ json: [] }));
  await page.goto('/study?view=materials&setId=' + course.id);
  await expect(page.getByRole('checkbox', { name: 'New course notes', exact: true })).toBeChecked();
  await expect(page.getByLabel('New study set name')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
});
