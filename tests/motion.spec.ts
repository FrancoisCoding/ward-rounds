import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const key = 'ward-rounds-motion-v1';

test('motion follows the device, persists explicit choices, and controls loading accents', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const controls = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('group', { name: 'Motion settings' });
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion', exact: true })).toBeChecked();
  await controls.getByRole('radio', { name: 'Full motion', exact: true }).check();
  await page.reload();
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Full motion', exact: true })).toBeChecked();
  await controls.getByRole('radio', { name: 'Motion off', exact: true }).check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expect.poll(() => page.evaluate((value) => localStorage.getItem(value), key)).toBe('off');
  await controls.getByRole('button', { name: 'Use device preference' }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion', exact: true })).toBeChecked();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(controls.getByRole('radio', { name: 'Full motion', exact: true })).toBeChecked();
  const quizId = '60000000-0000-4000-8000-000000000001';
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/quizzes/' + quizId + '/wards', async (route) => {
    await waiting;
    await route.fulfill({ status: 503, json: { error: 'Test loading complete.' } });
  });
  try {
    await page.goto('/solo?quizId=' + quizId);
    const loading = page.getByRole('status').filter({ hasText: 'Loading your ward' });
    await expect(loading).toBeVisible();
    await expect
      .poll(() => loading.evaluate((element) => element.getAnimations({ subtree: true }).length))
      .toBeGreaterThan(0);
    await controls.getByText('Motion:', { exact: false }).click();
    await controls.getByRole('radio', { name: 'Motion off', exact: true }).check();
    await expect
      .poll(() => loading.evaluate((element) => element.getAnimations({ subtree: true }).length))
      .toBe(0);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
  } finally {
    release();
  }
});

test('invalid or restricted device storage never prevents motion controls or study navigation', async ({
  page,
}) => {
  await page.addInitScript((value) => {
    localStorage.setItem(value, 'invalid-mode');
    Storage.prototype.setItem = () => {
      throw new Error('Device storage unavailable');
    };
    Storage.prototype.removeItem = () => {
      throw new Error('Device storage unavailable');
    };
  }, key);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const controls = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('group', { name: 'Motion settings' });
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion' })).toBeChecked();
  await controls.getByRole('radio', { name: 'Motion off' }).check();
  await expect(controls.getByRole('radio', { name: 'Motion off' })).toBeChecked();
  await page.getByRole('link', { name: 'Play sample ward', exact: true }).click();
  await expect(page.getByRole('radio', { name: /Assess breathing/ })).toBeVisible();
  const game = page.getByRole('banner').getByRole('group', { name: 'Motion settings' });
  await game.getByText('Motion:', { exact: false }).click();
  await expect(game.getByRole('radio', { name: 'Motion off' })).toBeChecked();
  const otherTab = await page.context().newPage();
  await otherTab.goto('/');
  await page.bringToFront();
  await otherTab.evaluate(() =>
    localStorage.setItem(
      'ward-rounds-audio-v1',
      JSON.stringify({ muted: true, ticking: false, volume: 25 }),
    ),
  );
  await expect(game.getByRole('radio', { name: 'Motion off' })).toBeChecked();
  await otherTab.close();
});

test('quiz effects acknowledge saved results, preserve case secrecy, and leave explanations usable when off', async ({
  page,
}, testInfo) => {
  await page.addInitScript((value) => {
    localStorage.setItem(value, 'full');
    localStorage.setItem(
      'ward-rounds-audio-v1',
      JSON.stringify({ muted: true, ticking: false, volume: 25 }),
    );
  }, key);
  await page.goto('/sample');
  const preferenceTab = await page.context().newPage();
  await preferenceTab.goto('/');
  await page.bringToFront();
  await page.clock.install({ time: new Date('2033-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2033-01-01T12:01:00Z'));
  for (const answer of ['Assess breathing', 'New confusion']) {
    if (answer === 'Assess breathing')
      await page.getByRole('radio', { name: /Assess breathing/ }).check();
    else {
      await page.getByRole('checkbox', { name: 'New confusion', exact: true }).check();
      await page
        .getByRole('checkbox', { name: 'Sudden difficulty breathing', exact: true })
        .check();
    }
    await page.getByRole('button', { name: 'Check answer', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Saved answer progress' })).toBeVisible();
    await expect(page.getByText('+100 points ↑', { exact: true })).toBeVisible();
    const context = page.getByRole('region', { name: 'Connect the clinical reasoning' });
    await expect(context.getByText('3 · Rationale', { exact: true })).toBeVisible();
    if (answer === 'Assess breathing') {
      await preferenceTab.evaluate((value) => localStorage.setItem(value, 'off'), key);
      await expect(page.getByText('+100 points ↑', { exact: true })).not.toBeVisible();
      await preferenceTab.evaluate((value) => localStorage.setItem(value, 'full'), key);
      await expect(
        page
          .getByRole('banner')
          .getByRole('button', { name: 'Motion: full', exact: true }),
      ).toBeVisible();
      await expect(page.getByText('+100 points ↑', { exact: true })).not.toBeVisible();
    }
    await page.clock.fastForward(1300);
    await expect(page.getByText('+100 points ↑', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Replay explanation', exact: true }).click();
    await expect(page.getByText('+100 points ↑', { exact: true })).toHaveCount(0);
    if (answer === 'New confusion') {
      await expect(page.getByRole('region', { name: 'Saved answer progress' }))
        .toMatchAriaSnapshot('- region "Saved answer progress":\n  - paragraph: 2 correct answers in a row');
      await page.screenshot({
        path: 'test-results/medical-feedback-' + testInfo.project.name + '.png',
        fullPage: true,
      });
    }
    await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }
  await page.clock.resume();
  for (const [blank, value] of [
    [1, 'Oxygen saturation'],
    [2, 'Baseline findings'],
  ] as const) {
    await page.getByRole('combobox', { name: 'Blank ' + blank, exact: true }).click();
    await page.getByRole('option', { name: value, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Response saved', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Saved answer progress' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Connect the clinical reasoning' })).toHaveCount(0);
  const game = page.getByRole('banner').getByRole('group', { name: 'Motion settings' });
  await game.getByText('Motion:', { exact: false }).click();
  const panelBounds = await game.getByRole('dialog', { name: 'Motion intensity' }).boundingBox();
  expect(panelBounds?.x).toBeGreaterThanOrEqual(0);
  expect((panelBounds?.x ?? 0) + (panelBounds?.width ?? 0)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
  await game.getByRole('radio', { name: 'Motion off', exact: true }).check();
  await game.getByText('Motion:', { exact: false }).click();
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: 'Ineffective breathing pattern' }).check();
  for (const name of [
    'Stay with the patient',
    'Escalate the change promptly',
    'Breathing effort',
    'Oxygen saturation trend',
  ]) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Saved answer progress' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: /Reassess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Case review', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Saved answer progress' }))
        .toMatchAriaSnapshot('- region "Saved answer progress":\n  - paragraph: 5 correct answers in a row');
  const review = page.getByRole('region', { name: 'Case review', exact: true });
  expect(await review.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(
    0,
  );
  await expect(review.getByRole('button', { name: 'Replay explanation', exact: true })).toHaveCount(
    3,
  );
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
  await page.getByRole('button', { name: 'See results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ward results' })).toBeVisible();
  await preferenceTab.evaluate((value) => localStorage.setItem(value, 'full'), key);
  await expect(game.getByRole('button', { name: 'Motion: full', exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('[data-accent="complete"]')
        .evaluate((element) => element.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
  await preferenceTab.close();
});
