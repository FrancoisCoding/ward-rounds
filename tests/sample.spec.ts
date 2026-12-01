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
  await expect(page.getByRole('complementary', { name: 'Patient chart', exact: true }))
    .toContainText('Patient chart · First shift');
  await expect(page.getByText('Chart update 1')).toHaveCount(0);
  const assessment = page.getByRole('combobox', { name: 'Blank 1' });
  const check = page.getByRole('button', { name: 'Check answer' });
  await expect(page.getByRole('heading', { name: 'Complete the sentence' })).toBeFocused();
  await expect(page.getByRole('combobox')).toHaveCount(2);
  await expect(page.getByText('0 of 2 blanks filled')).toBeVisible();
  await expect(check).toBeDisabled();
  await page.keyboard.press('Tab');
  await expect(assessment).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'Blank 2' })).toBeFocused();
  await expect(page.getByText('1 of 2 blanks filled')).toBeVisible();
  await expect(check).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Correct' })).toBeFocused();
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('Chart update 1')).toBeVisible();

  const concern = page.getByRole('radio', { name: 'Routine fatigue' });
  await concern.focus();
  await page.keyboard.press('Space');
  for (const name of ['Stay with the patient', 'Escalate the change promptly',
    'Breathing effort', 'Oxygen saturation trend']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('checkbox', { name, exact: true })).toBeFocused();
    await page.keyboard.press('Space');
  }
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Partial credit' })).toBeVisible();
  await expect(page.getByText('+80 accuracy points')).toBeVisible();
  await page.getByRole('button', { name: 'See results' }).click();
  await expect(page.getByRole('heading', { name: 'Ward results' })).toBeVisible();
  await expect(page.getByText('70% accuracy', { exact: true })).toBeVisible();
  const review = page.getByRole('region', { name: 'Answer review' });
  await review.getByText(/Identify the priority concern/).click();
  await expect(review.getByText('0 of 1 earned')).toBeVisible();
  await expect(review.getByText('Routine fatigue', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Replay round' }).click();
  await expect(page.getByText('Question 1 of 4')).toBeVisible();
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(/Document/);
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();

  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: /another blanket/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('combobox', { name: 'Blank 1' }).selectOption({ label: 'Meal preferences' });
  await page.getByRole('combobox', { name: 'Blank 2' }).selectOption({ label: 'Baseline findings' });
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Partial credit' })).toBeVisible();
  const feedback = page.getByRole('region', { name: 'Partial credit' });
  await expect(feedback.getByText('Meal preferences', { exact: true })).toBeVisible();
  await expect(feedback.getByText('Oxygen saturation', { exact: true })).toBeVisible();
  await expect(feedback.getByText('0 of 1 earned')).toBeVisible();
  await expect(feedback.getByText('1 of 1 earned')).toBeVisible();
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
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: /New confusion/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await expectAccessible();
  const first = page.getByRole('combobox', { name: 'Blank 1' });
  expect((await first.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  )).toBe(true);
  await first.selectOption('assessment-0');
  await page.getByRole('combobox', { name: 'Blank 2' }).selectOption('reference-0');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expectAccessible();
  await page.getByRole('button', { name: 'Next question' }).click();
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
