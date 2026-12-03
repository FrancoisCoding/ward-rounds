import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('home explains the available study workflow with usable next steps', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Nursing and medical exam practice | Ward Rounds');
  const main = page.getByRole('main');
  for (const name of [
    'Your notes. Your next great study session.',
    'Think through the patient, one decision at a time',
    'Recall it. Flip it. Make it stick.',
    'Keep your study momentum',
    'Your material stays private',
  ]) await expect(main.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(main).toContainText('three-stage patient case');
  await expect(main).toContainText('Anki-compatible');
  await expect(main).toContainText('Spaced repetition');
  for (const [name, href] of [
    ['Open study library', '/study'],
    ['Play sample ward', '/sample'],
    ['Discover community quizzes', '/discover'],
  ]) {
    const link = main.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href);
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect((await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/home-' + testInfo.project.name + '.png', fullPage: true });
  const discover = main.getByRole('link', { name: 'Discover community quizzes' });
  await discover.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/discover');
});
