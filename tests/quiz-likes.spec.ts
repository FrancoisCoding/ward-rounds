import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('likes a public quiz once per account and restores its state', async ({ page, request }) => {
  const id = randomUUID();
  const title = 'Likeable quiz ' + id;
  const provider = 'http://127.0.0.1:3139/test/publication';
  const endpoint = '/api/public-quizzes/' + id + '/likes';
  await request.put(provider, { data: { quizId: id, publication: {
    status: { id: 1, privateRevision: 0, displayName: 'Student club' },
    listing: { title, description: '', topic: '', tags: [],
      difficulty: 'easy', questionCount: 2, displayName: 'Student club' },
  } } });
  try {
    await page.goto('/quizzes/' + id);
    await expect(page.getByRole('link', { name: 'Sign in to like' })).toBeVisible();
    expect((await request.post(endpoint, { data: { shouldLike: true } })).status()).toBe(401);
    const session = await page.request.post('/api/session', { data: {
      email: 'likes-' + randomUUID() + '@example.test', password: 'test-password',
    } });
    expect(session.ok()).toBe(true);
    const crossOrigin = await page.request.post(endpoint, {
      headers: { origin: 'https://example.test' }, data: { shouldLike: true },
    });
    expect(crossOrigin.status()).toBe(403);
    await page.reload();
    const like = page.getByRole('button', { name: 'Like quiz', exact: true });
    await like.click();
    const liked = page.getByRole('button', { name: 'Liked', exact: true });
    await expect(liked).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('status', { name: 'Quiz likes' }))
      .toMatchAriaSnapshot('- status "Quiz likes": 1 like');
    const repeated = await page.request.post(endpoint, { data: { shouldLike: true } });
    expect((await repeated.json()).count).toBe(1);
    await page.goto('/discover?q=' + encodeURIComponent(title));
    await expect(page.getByRole('link', { name: title, exact: true })).toContainText('1 like');
    await page.getByRole('link', { name: title, exact: true }).click();
    await expect(liked).toHaveAttribute('aria-pressed', 'true');
    await page.route('**' + endpoint, async route => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 503, json: { error: 'Please retry your like.' } });
      } else await route.continue();
    });
    await liked.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Please retry' })).toBeVisible();
    await expect(liked).toHaveAttribute('aria-pressed', 'true');
    await page.unroute('**' + endpoint);
    await liked.click();
    await expect(like).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('status', { name: 'Quiz likes' }))
      .toMatchAriaSnapshot('- status "Quiz likes": 0 likes');
    await expect(page).toHaveTitle(title + ' | Ward Rounds');
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    await page.goto('/discover?q=' + encodeURIComponent(title));
    await expect(page.getByRole('link', { name: title, exact: true })).toContainText('0 likes');
    await request.put(provider, { data: { quizId: id, publication: null } });
    expect((await page.request.post(endpoint, { data: { shouldLike: true } })).status()).toBe(404);
  } finally {
    await request.put(provider, { data: { quizId: id, publication: null } });
  }
});
