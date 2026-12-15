import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

/** The one check that runs on a phone as well: pages fit, and pass automated accessibility rules. */
async function expectUsable(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth
    <= document.documentElement.clientWidth), path + ' scrolls sideways').toBe(true);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations, path).toEqual([]);
}

test('public pages fit the screen and are accessible @phone', async ({ page }) => {
  for (const path of ['/', '/sample', '/discover', '/trust', '/study']) await expectUsable(page, path);
});

test('study library pages fit the screen and are accessible @phone', async ({ page }) => {
  const session = await page.request.post('/api/session', {
    data: { email: `layout-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Cardiac exam' } });
  expect(created.ok()).toBe(true);
  for (const view of ['overview', 'materials', 'quizzes']) {
    await expectUsable(page, '/study?view=' + view);
  }
});
