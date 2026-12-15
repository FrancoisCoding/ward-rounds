import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { z } from 'zod';

const emailResponse = z.object({ email: z.string() });
const setResponse = z.object({ id: z.uuid() });
const metadataEndpoint = 'http://127.0.0.1:3139/test/account-metadata';

async function openSidebar(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
  }
}

async function setMetadata(page: Page, email: string, metadata: Record<string, string>) {
  const response = await page.request.put(metadataEndpoint, { data: { email, metadata } });
  expect(response.ok()).toBe(true);
  await page.reload();
  await openSidebar(page);
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations()
      .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations))
      .map(animation => animation.finished));
  });
}

test('collapsed and mobile account controls preserve focus, retry sign-out, and clear private state', async ({
  page,
}) => {
  const email = `account-${randomUUID()}@example.test`;
  const signedIn = await page.request.post('/api/session', {
    data: {
      email,
      password: 'student-test-password',
    },
  });
  expect(signedIn.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Private account course' },
  });
  const { id } = setResponse.parse(await created.json());
  await page.request.post('/api/study-sets/' + id, {
    multipart: {
      title: 'Private lecture',
      text: 'Compare new findings with baseline.',
    },
  });
  await page.goto('/discover');
  await page.goto('/study?view=materials&setId=' + id);
  await expect(page.getByRole('checkbox', { name: 'Private lecture', exact: true })).toBeVisible();
  const isDesktop = (page.viewportSize()?.width ?? 0) >= 1024;
  await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
  const trigger = page.getByRole('button', { name: /^Account menu for / });
  await expect(trigger).toBeVisible();
  const bounds = await trigger.boundingBox();
  expect(bounds?.width).toBeGreaterThanOrEqual(44);
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  await expect(trigger.getByText('AC', { exact: true })).toBeVisible();
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const signOut = page.getByRole('menuitem', { name: 'Sign out', exact: true });
  await expect(signOut).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  if (!isDesktop) {
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Toggle navigation', exact: true }),
    ).toBeFocused();
    await openSidebar(page);
  }
  const pending = Promise.withResolvers<void>();
  await page.route('**/api/session', async (route) => {
    if (route.request().method() === 'DELETE') {
      await pending.promise;
      await route.fulfill({ status: 503, json: { error: 'Could not sign out. Try again.' } });
    } else await route.continue();
  });
  await trigger.click();
  await signOut.click();
  try {
    await expect(trigger).toHaveAttribute('aria-busy', 'true');
  } finally {
    pending.resolve();
  }
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not sign out. Try again.' }),
  ).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-busy', 'false');
  if (!isDesktop) await page.keyboard.press('Escape');
  await expect(page.getByRole('checkbox', { name: 'Private lecture', exact: true })).toBeVisible();
  if (!isDesktop) await openSidebar(page);
  await page.unroute('**/api/session');
  await trigger.click();
  await signOut.click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to Ward Rounds', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Account menu for / })).toHaveCount(0);
  expect((await page.request.get('/api/study-sets')).status()).toBe(401);
  await page.goBack();
  await expect(page).toHaveURL(/\/discover/);
  await expect(
    page.getByRole('button', { name: /^Account menu for /, includeHidden: true }),
  ).toHaveCount(0);
  await page.goto('/study');
  await page.getByLabel('Email').fill(`new-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('student-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('New study set name')).toBeVisible();
  await expect(page.getByText('Private account course', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Private lecture', exact: true })).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Account menu for / })).toHaveCount(0);
});
