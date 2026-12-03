import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const key = 'ward-rounds-motion-v1';

test('motion follows the device, persists explicit choices, and controls loading accents', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const controls = page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('group', { name: 'Motion settings' });
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion', exact: true })).toBeChecked();
  await controls.getByRole('radio', { name: 'Full motion', exact: true }).check();
  await page.reload();
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Full motion', exact: true })).toBeChecked();
  await controls.getByRole('radio', { name: 'Motion off', exact: true }).check();
  await expect.poll(() => page.evaluate(value => localStorage.getItem(value), key)).toBe('off');
  await controls.getByRole('button', { name: 'Use device preference' }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion', exact: true })).toBeChecked();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(controls.getByRole('radio', { name: 'Full motion', exact: true })).toBeChecked();
  const quizId = '60000000-0000-4000-8000-000000000001';
  let release: () => void = () => {};
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/quizzes/' + quizId + '/wards', async route => {
    await waiting;
    await route.fulfill({ status: 503, json: { error: 'Test loading complete.' } });
  });
  try {
    await page.goto('/solo?quizId=' + quizId);
    const loading = page.getByRole('status').filter({ hasText: 'Loading your ward' });
    await expect(loading).toBeVisible();
    await expect.poll(() => loading.evaluate(element => element.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
    await controls.getByText('Motion:', { exact: false }).click();
    await controls.getByRole('radio', { name: 'Motion off', exact: true }).check();
    await expect.poll(() => loading.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  } finally { release(); }
});

test('invalid or restricted device storage never prevents motion controls or study navigation', async ({ page }) => {
  await page.addInitScript(value => {
    localStorage.setItem(value, 'invalid-mode');
    Storage.prototype.setItem = () => { throw new Error('Device storage unavailable'); };
    Storage.prototype.removeItem = () => { throw new Error('Device storage unavailable'); };
  }, key);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const controls = page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('group', { name: 'Motion settings' });
  await controls.getByText('Motion:', { exact: false }).click();
  await expect(controls.getByRole('radio', { name: 'Reduced motion' })).toBeChecked();
  await controls.getByRole('radio', { name: 'Motion off' }).check();
  await expect(controls.getByRole('radio', { name: 'Motion off' })).toBeChecked();
  await page.getByRole('link', { name: 'Play sample ward', exact: true }).click();
  await expect(page.getByRole('radio', { name: /Assess breathing/ })).toBeVisible();
  const game = page.getByRole('region', { name: 'Game audio' });
  await game.getByText('Motion:', { exact: false }).click();
  await expect(game.getByRole('radio', { name: 'Motion off' })).toBeChecked();
});
