import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function chooseBlank(page: Page, position: number, answer: string) {
  await page.getByRole('combobox', { name: `Blank ${position}`, exact: true }).click();
  await page.getByRole('option', { name: answer, exact: true }).click();
}

test('plays a sample, reviews a mistake, and replays', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Try a sample ward first' }).click();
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
  const firstOption = page.getByRole('option', { name: 'Oxygen saturation' });
  await expect(firstOption).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Meal preferences' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(assessment).toBeFocused();
  await page.keyboard.press('Tab');
  const reference = page.getByRole('combobox', { name: 'Blank 2' });
  await expect(reference).toBeFocused();
  await expect(page.getByText('1 of 2 blanks filled')).toBeVisible();
  await expect(check).toBeDisabled();
  await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: 'Baseline findings' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(reference).toBeFocused();
  await expect(page.getByText('1 of 2 blanks filled')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: 'Baseline findings' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(reference).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Response saved' })).toBeFocused();
  await expect(page.getByText('Oxygenation and changes from baseline help guide the immediate assessment.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue case' }).click();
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
  await expect(page.getByRole('heading', { name: 'Response saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: /Reassess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Case review' })).toBeFocused();
  await expect(page.getByText('80% credit', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'See results' }).click();
  await expect(page.getByRole('heading', { name: 'Ward results' })).toBeVisible();
  await expect(page.getByText('76% accuracy', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Current score' })).toHaveCount(0);
  const review = page.getByRole('region', { name: 'Answer review' });
  await expect(review).toContainText('5 of 5 questions available');
  await expect(review.locator('summary')).toHaveCount(5);
  await review.locator('summary').nth(1).click();
  await expect(review.getByText('Your answer', { exact: true })).toBeVisible();
  await expect(review.getByText('Study tip:', { exact: true })).toBeVisible();
  await review.locator('summary').nth(1).click();
  await review.getByText(/Identify the priority concern/).click();
  await expect(review.getByText('0 of 1 earned')).toBeVisible();
  await expect(review.getByText('Routine fatigue', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Replay round' }).click();
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(/Document/);
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();

  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: /another blanket/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Next question' }).click();
  await chooseBlank(page, 1, 'Oxygen saturation');
  await chooseBlank(page, 1, 'Clear answer');
  await expect(page.getByText('0 of 2 blanks filled')).toBeVisible();
  await chooseBlank(page, 1, 'Meal preferences');
  await chooseBlank(page, 2, 'Baseline findings');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Response saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: 'Ineffective breathing pattern' }).check();
  for (const name of ['Stay with the patient', 'Escalate the change promptly',
    'Breathing effort', 'Oxygen saturation trend']) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: /Reassess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  const feedback = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Priority action' }) });
  await expect(feedback.getByText('Meal preferences', { exact: true })).toBeVisible();
  await expect(feedback.getByText('Oxygen saturation', { exact: true })).toBeVisible();
  await expect(feedback.getByText('0 of 1 earned')).toBeVisible();
  await expect(feedback.getByText('1 of 1 earned')).toBeVisible();
});

test('sample answer controls pass automated accessibility checks', async ({ page }, testInfo) => {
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
  const hasTouch = testInfo.project.use.hasTouch;
  if (hasTouch) await first.tap();
  else await first.click();
  const menu = page.getByRole('listbox', { name: 'Blank 1' });
  await expect(menu).toBeVisible();
  const bounds = await menu.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(viewport?.width ?? 0);
  if (viewport && viewport.width < 768) {
    const triggerBounds = await first.boundingBox();
    expect(bounds?.y).toBeGreaterThanOrEqual((triggerBounds?.y ?? 0) + (triggerBounds?.height ?? 0));
  }
  const option = menu.getByRole('option', { name: 'Oxygen saturation' });
  expect((await option.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expectAccessible();
  if (hasTouch) await option.tap();
  else await option.click();
  await first.click();
  await expect(menu.getByRole('option', { name: 'Oxygen saturation' }))
    .toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await chooseBlank(page, 2, 'Baseline findings');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expectAccessible();
  await page.getByRole('button', { name: 'Continue case' }).click();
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
  await expect(page.getByRole('button', { name: 'Replay explanation' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next question' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Which changes/ })).toBeFocused();
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  )).toBe(true);
});
