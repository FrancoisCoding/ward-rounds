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
