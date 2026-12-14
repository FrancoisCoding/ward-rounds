import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('home explains the available study workflow with usable next steps', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Nursing and medical exam practice | Ward Rounds');
  const main = page.getByRole('main');
  for (const name of [
    /Study your notes/,
    'How to play',
    'Bring what you’re studying',
    'Play through wards',
    'Know what to revisit',
  ]) await expect(main.getByRole('heading', { name })).toBeVisible();
  await expect(main).toContainText('Score 80% to unlock the next ward');
  await expect(main).toContainText('Your uploaded materials stay private.');
  const hero = main.getByRole('region', { name: /Study your notes/ });
  for (const [name, href] of [
    ['Open study library', '/study'],
    ['Try a sample ward first', '/sample'],
  ]) {
    const link = hero.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  const discover = page.getByRole('banner').getByRole('link', { name: 'Discover' });
  await expect(discover).toHaveAttribute('href', '/discover');
  expect((await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/home-' + testInfo.project.name + '.png', fullPage: true });
  await discover.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/discover');
});
