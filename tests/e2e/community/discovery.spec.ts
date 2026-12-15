import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('searches published quizzes with shareable filters', async ({ page, request }) => {
  const provider = process.env.DISCOVERY_TEST_PROVIDER ?? 'http://127.0.0.1:3139';
  const id = randomUUID();
  const title = 'Assessment ' + id;
  const seed = await request.put(provider + '/test/publication', {
    data: { quizId: id, publication: {
      status: { id: 1, privateRevision: 0, displayName: 'Student club' },
      listing: { title, description: 'Review clinical cues.', topic: 'Assessment',
        tags: ['cues'], questionCount: 8, difficulty: 'medium', displayName: 'Student club' },
    } },
  });
  expect(seed.ok()).toBe(true);
  try {
    await page.goto('/discover?q=' + encodeURIComponent(title));
    await expect(page.getByRole('status')).toHaveText('1 quiz found');
    await expect(page.getByRole('link', { name: title })).toBeVisible();
    await expect(page.getByRole('link', { name: title })).toContainText('0 likes');
    await expect(page.getByRole('link', { name: 'View quiz', exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Difficulty', exact: true }).selectOption('easy');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/difficulty=easy/);
    await expect(page.getByRole('heading', { name: 'No quizzes found' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Difficulty', exact: true }).selectOption('medium');
    await page.getByRole('textbox', { name: 'Topic', exact: true }).fill('Assessment');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('link', { name: title })).toBeVisible();
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole('link', { name: title, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  } finally {
    await request.put(provider + '/test/publication', { data: { quizId: id, publication: null } });
  }
});
