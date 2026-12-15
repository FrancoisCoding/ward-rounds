import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('posts, edits, closes, and deletes a quiz comment', async ({ page, request }) => {
  await page.request.post('/api/session', { data: {
    email: 'comments-' + randomUUID() + '@example.test', password: 'test-password',
  } });
  const set = await page.request.post('/api/study-sets', { data: { title: 'Discussion quiz' } });
  const { id: setId } = await set.json();
  await page.request.post('/api/study-sets/' + setId, {
    multipart: { title: 'Private notes', text: 'Compare clinical cues.' },
  });
  await page.goto('/study?view=quizzes&setId=' + setId);
  await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
  await page.getByRole('link', { name: 'Open quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Clinical cues practice' })).toBeVisible();
  const id = new URL(page.url()).pathname.split('/').at(-1);
  const provider = 'http://127.0.0.1:3139/test/publication';
  const endpoint = '/api/public-quizzes/' + id + '/comments';
  await request.put(provider, { data: { quizId: id, publication: {
    status: { id: 1, privateRevision: 0, displayName: 'Student club' },
    listing: { title: 'Discussion quiz', description: '', topic: '', tags: [],
      difficulty: 'easy', questionCount: 2, displayName: 'Student club' },
  } } });
  try {
    expect((await request.post(endpoint, { data: {} })).status()).toBe(401);
    const badOrigin = await page.request.post(endpoint, {
      data: { action: 'close' }, headers: { origin: 'https://example.test' },
    });
    expect(badOrigin.status()).toBe(403);
    await page.goto('/quizzes/' + id);
    const discussion = page.getByRole('region', { name: 'Discussion', exact: true });
    await expect(discussion.getByText('No comments yet.')).toBeVisible();
    const form = discussion.getByRole('form', { name: 'Post a comment' });
    await form.getByLabel('Display name').fill('Study partner');
    await form.getByLabel('Comment', { exact: true }).fill('<b>Which cue comes first?</b>');
    await page.route('**' + endpoint, async route => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 503, json: { error: 'Try again.' } });
      } else await route.continue();
    });
    await form.getByRole('button', { name: 'Post comment' }).click();
    await expect(form.getByLabel('Comment', { exact: true })).toHaveValue('<b>Which cue comes first?</b>');
    await expect(discussion.getByRole('alert')).toHaveText('Try again.');
    await page.unroute('**' + endpoint);
    await form.getByRole('button', { name: 'Post comment' }).click();
    await expect(discussion.getByText('<b>Which cue comes first?</b>', { exact: true })).toBeVisible();
    expect(await discussion.locator('b').count()).toBe(0);
    await discussion.getByRole('button', { name: 'Edit comment', exact: true }).click();
    const editor = discussion.getByRole('form', { name: 'Edit comment' });
    await expect(editor.getByLabel('Comment', { exact: true })).toBeFocused();
    await editor.getByLabel('Comment', { exact: true }).fill('Reviewed the priority assessment.');
    await editor.getByRole('button', { name: 'Save comment' }).click();
    await expect(discussion.getByText('Reviewed the priority assessment.', { exact: true }))
      .toBeVisible();
    await page.reload();
    await expect(discussion.getByText('Reviewed the priority assessment.', { exact: true }))
      .toBeVisible();
    await discussion.getByRole('button', { name: 'Close comments' }).click();
    await expect(discussion.getByText('Comments are closed.')).toBeVisible();
    await expect(form).toHaveCount(0);
    await discussion.getByRole('button', { name: 'Delete comment', exact: true }).click();
    await discussion.getByRole('button', { name: 'Keep comment' }).click();
    await expect(discussion.getByText('Reviewed the priority assessment.', { exact: true }))
      .toBeVisible();
    await discussion.getByRole('button', { name: 'Delete comment', exact: true }).click();
    await discussion.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(discussion.getByText('No comments yet.')).toBeVisible();
    await discussion.getByRole('button', { name: 'Reopen comments' }).click();
    await expect(form).toBeVisible();
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    await request.put(provider, { data: { quizId: id, publication: null } });
    expect((await request.get(endpoint)).status()).toBe(404);
  } finally {
    await request.put(provider, { data: { quizId: id, publication: null } });
  }
});
