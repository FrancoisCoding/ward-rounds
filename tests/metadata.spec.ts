import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('public pages have canonical URLs and private pages have generic metadata', async ({ page }) => {
  const titles = new Set<string>();
  for (const [path, name] of [
    ['/', 'Nursing and medical exam practice'],
    ['/sample', 'Sample ward'],
    ['/discover', 'Discover practice quizzes'],
    ['/study', 'Sign in'],
    ['/solo', 'Solo wards'],
    ['/solo?quizId=20000000-0000-4000-8000-000000000001'
      + '&attempt=20000000-0000-4000-8000-000000000002', 'Saved ward attempt'],
    ['/page-that-does-not-exist', 'Page not found'],
  ]) {
    await page.goto(path);
    await expect(page).toHaveTitle(name + ' | Ward Rounds');
    titles.add(await page.title());
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
    if (['/', '/sample', '/discover'].includes(path)) {
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical && new URL(canonical).pathname).toBe(path);
    } else {
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
    }
  }
  expect(titles.size).toBe(7);
  const session = await page.request.post('/api/session', { data: {
    email: `student-${randomUUID()}@example.test`, password: 'test-password',
  } });
  expect(session.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Private exam' } });
  const { id } = await created.json();
  const source = await page.request.post(`/api/study-sets/${id}`, {
    multipart: { title: 'Private lecture', text: 'Private course notes.' },
  });
  const { id: sourceId } = await source.json();
  for (const [path, title] of [
    ['/study', 'Study library'],
    [`/study?view=materials&setId=${id}`, 'Study materials'],
    [`/study?view=quizzes&setId=${id}`, 'Practice quizzes'],
    [`/study/sets/${id}/plan`, 'Study plan'],
    [`/study/sources/${sourceId}`, 'Source review'],
  ]) {
    await page.goto(path);
    await expect(page).toHaveTitle(title + ' | Ward Rounds');
    const description = page.locator('meta[name="description"]');
    await expect(description).toHaveAttribute('content', /\S/);
    await expect(description).not.toHaveAttribute('content', /Private (exam|lecture|course)/);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
  }
  const sitemap = await page.request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  expect([...((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g))]
    .map(match => new URL(match[1]).pathname)).toEqual([
      '/', '/sample', '/discover', '/trust', '/trust/privacy', '/trust/terms',
      '/trust/cookies', '/trust/contact', '/trust/acceptable-use', '/trust/accessibility',
    ]);
});
