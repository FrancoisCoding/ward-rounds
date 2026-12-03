import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('home explains the available study workflow with usable next steps', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Nursing and medical exam practice | Ward Rounds');
  const main = page.getByRole('main');
  for (const name of [
    /Study your notes/,
    /The answer matters/,
    'Recall it. Reveal it. Review it.',
    'Make the next round count.',
    'Practice with the community.',
  ]) await expect(main.getByRole('heading', { name })).toBeVisible();
  await expect(main).toContainText('three-stage patient case');
  await expect(main).toContainText('Anki-compatible');
  await expect(main).toContainText('spaced repetition');
  await expect(main).toContainText('Your uploaded materials stay private.');
  const hero = main.getByRole('region', { name: /Study your notes/ });
  for (const [name, href] of [
    ['Open study library', '/study'],
    ['Play sample ward', '/sample'],
  ]) {
    const link = hero.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(main.getByRole('link', { name: 'Discover community quizzes' })).toHaveAttribute('href', '/discover');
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
