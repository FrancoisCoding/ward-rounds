import { expect, test } from '@playwright/test';

test('starts Google sign-in through Supabase and establishes a server session', async ({ page }) => {
  await page.goto('/study');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Study library' })).toBeVisible();
  await expect(page).toHaveURL(/\/study$/);
  expect((await page.context().cookies()).some(cookie =>
    cookie.name.includes('auth-token') && cookie.httpOnly,
  )).toBe(true);
});

test('returns failed Google sign-in to the study library safely', async ({ request, page }) => {
  const rejected = await request.post('/api/session/google', {
    headers: { Origin: 'https://example.invalid' },
  });
  expect(rejected.status()).toBe(403);
  await page.goto('/auth/callback?next=https%3A%2F%2Fexample.invalid');
  await expect(page).toHaveURL(/\/study\?auth=google_failed$/);
  await expect(page.getByRole('alert').filter({ hasText: 'Google sign-in could not be completed' }))
    .toBeVisible();
});
