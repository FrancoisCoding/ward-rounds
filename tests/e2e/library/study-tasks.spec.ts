import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { studySetSchema } from '../../../lib/study-contract';

async function createCourse(page: Page) {
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: `task-${randomUUID()}@example.test`,
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  const response = await page.request.post('/api/study-sets', {
    data: { title: 'Exam preparation' },
  });
  return studySetSchema.parse(await response.json());
}

test('generation rows expose only saved states and keep menus and confirmation accessible', async ({
  page,
}, info) => {
  const course = await createCourse(page);
  const statuses = ['queued', 'processing', 'completed', 'failed', 'cancelled'] as const;
  const now = new Date().toISOString();
  await page.route(`**/api/study-sets/${course.id}/quizzes`, (route) =>
    route.fulfill({
      json: statuses.map((status) => ({
        id: randomUUID(),
        difficulty: 'medium',
        status,
        created_at: now,
        updated_at: now,
        error_message:
          status === 'failed' ? 'The source could not be verified. Retry generation.' : null,
      })),
    }),
  );
  await page.goto('/study?view=quizzes&setId=' + course.id);
  const history = page.getByRole('list', { name: 'Quiz history' });
  for (const state of ['Queued', 'Processing', 'Ready', 'Generation failed', 'Cancelled']) {
    await expect(history.getByText('Medium · ' + state, { exact: true })).toBeVisible();
  }
  const processing = history.getByRole('listitem').filter({ hasText: 'Medium · Processing' });
  await expect(history.getByText('Generation details', { exact: true })).toHaveCount(0);
  await expect(history.getByText('Request ID', { exact: true })).toHaveCount(0);
  await expect(
    processing.getByText('Your quiz will be saved here. You can return later.'),
  ).toBeVisible();
  await expect(processing).not.toContainText(
    /reading sources|writing questions|checking references|\bETA\b/i,
  );
  await expect(processing.getByRole('progressbar')).toHaveCount(0);
  await page.reload();
  await expect(history.getByText('Medium · Processing', { exact: true })).toBeVisible();
  const failed = history.getByRole('listitem').filter({ hasText: 'Medium · Generation failed' });
  const actions = failed.getByRole('button', { name: 'Quiz actions for medium quiz' });
  await actions.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Quiz actions' });
  await expect(menu.getByRole('menuitem', { name: 'Retry generation' })).toBeDisabled();
  const remove = menu.getByRole('menuitem', { name: 'Delete quiz' });
  await expect(remove).toBeVisible();
  await page.screenshot({
    path: 'test-results/task-menu-' + info.project.name + '.png',
    fullPage: true,
  });
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(actions).toBeFocused();
  await actions.click();
  await page.getByRole('menuitem', { name: 'Delete quiz' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete quiz?' });
  await expect(dialog.getByRole('button', { name: 'Keep quiz' })).toBeFocused();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(actions).toBeFocused();
});

test('file drops validate locally, preserve a failed upload, and retry the original request', async ({
  page,
}, info) => {
  const course = await createCourse(page);
  await page.goto('/study?view=materials&setId=' + course.id);
  const dropzone = page.getByRole('group', { name: 'Upload study material' });
  const submit = page.getByRole('button', { name: 'Add source', exact: true });
  await expect(submit).toBeDisabled();
  const invalid = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['invalid'], 'program.exe'));
    return transfer;
  });
  await dropzone.dispatchEvent('drop', { dataTransfer: invalid });
  await expect(page.getByRole('alert').filter({ hasText: 'Choose a PPTX' })).toBeVisible();
  await expect(submit).toBeDisabled();
  const oversized = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(50_000_001)], 'Too large.pdf'));
    return transfer;
  });
  await dropzone.dispatchEvent('drop', { dataTransfer: oversized });
  await expect(
    page.getByRole('alert').filter({ hasText: 'Choose a file up to 50 MB.' }),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await oversized.dispose();
  const multiple = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['first'], 'First.txt'));
    transfer.items.add(new File(['second'], 'Second.txt'));
    return transfer;
  });
  await dropzone.dispatchEvent('drop', { dataTransfer: multiple });
  await expect(
    page.getByRole('alert').filter({ hasText: 'Choose one file at a time.' }),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await multiple.dispose();
  const valid = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File(['Assess breathing and compare with the patient baseline.'], 'Lecture.txt', {
        type: 'text/plain',
        lastModified: 1,
      }),
    );
    return transfer;
  });
  await dropzone.dispatchEvent('drop', { dataTransfer: valid });
  await expect(page.getByRole('status').filter({ hasText: 'Lecture.txt' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove selected file' }).click();
  await expect(page.getByLabel('Study material file')).toBeFocused();
  await expect(submit).toBeDisabled();
  await dropzone.dispatchEvent('drop', { dataTransfer: valid });
  await expect(submit).toBeEnabled();
  await page.screenshot({
    path: 'test-results/upload-surface-' + info.project.name + '.png',
    fullPage: true,
  });
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  const ids: string[] = [];
  let transfers = 0;
  let shouldFail = true;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/upload/resumable/sign'))
      transfers += 1;
  });
  const input = z.object({ id: z.uuid() });
  await page.route(`**/api/study-sets/${course.id}/uploads`, async (route) => {
    if (route.request().method() === 'POST')
      ids.push(input.parse(route.request().postDataJSON()).id);
    if (route.request().method() === 'PATCH' && shouldFail) {
      shouldFail = false;
      await route.fulfill({
        status: 503,
        json: { error: 'Could not process the uploaded source. Try again.' },
      });
    } else await route.continue();
  });
  await submit.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not process' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Lecture.txt' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry upload', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Lecture.txt', exact: true })).toBeChecked();
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  expect(transfers).toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
