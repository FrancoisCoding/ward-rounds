import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('plays a sample, reviews a mistake, and replays', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Play sample ward' }).click();
  await page.getByRole('radio', { name: /Document/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible();
  await expect(page.getByText('Sample lesson · Priority assessment')).toBeVisible();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: /New confusion/ }).check();
  await page.getByRole('checkbox', { name: /Sudden difficulty/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Correct' })).toBeVisible();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('textbox', { name: 'Your response' }).fill('Check SpO2.');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Correct' })).toBeVisible();
  await page.getByRole('button', { name: 'See results' }).click();
  await expect(page.getByRole('heading', { name: 'Ward results' })).toBeVisible();
  await expect(page.getByText('You answered 2 of 3 questions correctly.')).toBeVisible();
  await page.getByRole('button', { name: 'Replay round' }).click();
  await expect(page.getByText('Question 1 of 3')).toBeVisible();
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(/Document/);
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();

  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: /another blanket/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('textbox', { name: 'Your response' }).fill('Do not assess breathing.');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible();
});

test('sample answer controls pass automated accessibility checks', async ({ page }) => {
  await page.goto('/sample');
  async function expectAccessible() {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
  }
  await expectAccessible();
  await page.getByRole('radio', { name: /Document/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expectAccessible();
});

test('keyboard play moves focus to feedback and the next question', async ({ page }) => {
  await page.goto('/sample');
  const answer = page.getByRole('radio', { name: /Assess breathing/ });
  await answer.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Which changes/ })).toBeFocused();
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  )).toBe(true);
});
