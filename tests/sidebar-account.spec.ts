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

test('sidebar account uses Google images, safe initials, and functional keyboard menus', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Account menu for / })).toHaveCount(0);
  await page.goto('/study');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Study library', exact: true })).toBeVisible();
  const response = await page.request.get('/api/session');
  const { email } = emailResponse.parse(await response.json());
  const avatar = 'https://lh3.googleusercontent.com/ward-rounds-test.svg';
  const referrers: (string | null)[] = [];
  await page.route(avatar, async (route) => {
    referrers.push(await route.request().headerValue('referer'));
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#215941"/><circle cx="16" cy="12" r="6" fill="#e7f0e1"/></svg>',
    });
  });
  await setMetadata(page, email, { full_name: 'Student Nurse', avatar_url: avatar });
  const trigger = page.getByRole('button', { name: /^Account menu for / });
  await expect(trigger).toBeVisible();
  await expect(trigger.locator('img')).toHaveAttribute('src', avatar);
  await expect(trigger.locator('img')).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(trigger.locator('img')).toBeVisible();
  expect(referrers.length).toBeGreaterThan(0);
  expect(referrers.every((value) => value === null)).toBe(true);
  await expect(
    page.getByRole('banner').getByRole('button', { name: /^Account menu for / }),
  ).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Account options', exact: true });
  await expect(menu.getByRole('menuitem', { name: 'Sign out', exact: true })).toBeFocused();
  await expect(menu.getByRole('menuitem')).toHaveCount(1);
  await expect(menu).not.toContainText('Profile');
  await expect(menu).not.toContainText('Billing');
  await expect(menu).not.toContainText('Settings');
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('sidebar-account.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  const failed = 'https://lh3.googleusercontent.com/failed-test.png';
  await page.route(failed, (route) => route.abort());
  await setMetadata(page, email, { full_name: 'Student Nurse', avatar_url: failed });
  await expect(trigger.getByText('SN', { exact: true })).toBeVisible();
  await expect(trigger.locator('img')).toHaveCount(0);
  await setMetadata(page, email, { full_name: 'Different Student' });
  await expect(trigger.getByText('DS', { exact: true })).toBeVisible();
  let unsafeRequests = 0;
  await page.route('https://untrusted.example/avatar.png', async (route) => {
    unsafeRequests++;
    await route.abort();
  });
  await setMetadata(page, email, {
    full_name: 'Different Student',
    avatar_url: 'https://untrusted.example/avatar.png',
  });
  await expect(trigger.getByText('DS', { exact: true })).toBeVisible();
  expect(unsafeRequests).toBe(0);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page
    .getByRole('navigation', { name: 'Study navigation', exact: true })
    .getByRole('link', { name: 'Discovery', exact: true })
    .click();
  await expect(page).toHaveURL(/\/discover/);
  await openSidebar(page);
  await expect(trigger.getByText('DS', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Account menu for / })).toHaveCount(1);
});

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
