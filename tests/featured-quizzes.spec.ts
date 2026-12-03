import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('switches Featured periods and keeps search results focused', async ({ page, request }) => {
  const weeklyId = randomUUID();
  const monthlyId = randomUUID();
  const weeklyTitle = 'Weekly quiz ' + weeklyId;
  const monthlyTitle = 'Monthly quiz ' + monthlyId;
  const provider = 'http://127.0.0.1:3139/test/publication';
  for (const [id, title, weekPlayers, monthPlayers] of [
    [weeklyId, weeklyTitle, 5, 5], [monthlyId, monthlyTitle, 0, 9],
  ] as const) {
    const seeded = await request.put(provider, { data: { quizId: id, publication: {
      status: { id: 1, privateRevision: 0, displayName: 'Study club' },
      listing: { title, description: 'Review clinical cues.', topic: 'Assessment', tags: [],
        difficulty: 'medium', questionCount: 8, displayName: 'Study club' },
      weekPlayers, monthPlayers, recentLikes: 1, totalLikes: 7,
    } } });
    expect(seeded.ok()).toBe(true);
  }
  try {
    await page.goto('/discover');
    const featured = page.getByRole('region', { name: 'Featured quizzes' });
    await expect(featured.getByRole('link', { name: 'This Week', exact: true }))
      .toHaveAttribute('aria-current', 'page');
    await expect(featured.getByRole('link', { name: weeklyTitle, exact: true })).toBeVisible();
    await expect(featured.getByRole('link', { name: weeklyTitle, exact: true })).toContainText('7 likes');
    await expect(featured.getByRole('link', { name: 'View featured quiz' })).toHaveCount(0);
    await expect(featured.getByRole('link', { name: monthlyTitle, exact: true })).toHaveCount(0);
    await featured.getByRole('link', { name: 'This Month', exact: true }).click();
    await expect(page).toHaveURL(/period=month/);
    await expect(featured.getByRole('link', { name: monthlyTitle, exact: true })).toBeVisible();
    await expect(featured.getByText('Popular with students over the last 30 days.')).toBeVisible();
    await expect(page).toHaveTitle('Discover practice quizzes | Ward Rounds');
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByLabel('Search quizzes').fill(weeklyTitle);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/period=month/);
    await expect(featured).toHaveCount(0);
    await expect(page.getByRole('link', { name: weeklyTitle, exact: true })).toBeVisible();
    await request.put(provider, { data: { quizId: weeklyId, publication: null } });
    await page.goto('/discover?period=month');
    await expect(featured.getByRole('link', { name: weeklyTitle, exact: true })).toHaveCount(0);
    await expect(featured.getByRole('link', { name: monthlyTitle, exact: true })).toBeVisible();
  } finally {
    for (const id of [weeklyId, monthlyId]) {
      await request.put(provider, { data: { quizId: id, publication: null } });
    }
  }
});
