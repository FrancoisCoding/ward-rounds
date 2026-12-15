import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { z } from 'zod';

const storedSession = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  token_type: z.string(),
  expires_in: z.number(),
  expires_at: z.number(),
  user: z.object({ id: z.uuid(), email: z.email(), aud: z.string() }),
});

for (const isRevoked of [false, true]) {
  test(
    isRevoked
      ? 'a revoked session returns to sign-in without a server error'
      : 'an expired session refreshes before rendering the study library',
    async ({ page }) => {
      const email = `refresh-${randomUUID()}@example.test`;
      const signedIn = await page.request.post('/api/session', {
        data: { email, password: 'student-test-password' },
      });
      expect(signedIn.ok()).toBe(true);
      const cookie = (await page.context().cookies()).find((item) =>
        item.name.endsWith('-auth-token'),
      );
      expect(cookie).toBeDefined();
      if (!cookie) throw new Error('Expected the signed-in session cookie.');
      const session = storedSession.parse(
        JSON.parse(Buffer.from(cookie.value.slice('base64-'.length), 'base64url').toString('utf8')),
      );
      session.expires_at = Math.floor(Date.now() / 1000) - 3600;
      if (isRevoked) session.refresh_token = 'revoked-test-token';
      const expiredValue = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
      await page.context().addCookies([{ ...cookie, value: expiredValue }]);
      const response = await page.goto('/study?');
      expect(response?.status()).toBe(200);
      expect(response?.headers()['cache-control']).toContain('private');
      expect(response?.headers()['cache-control']).toContain('no-store');
      await expect(
        page.getByRole('heading', {
          name: isRevoked ? 'Sign in to Ward Rounds' : 'Study library',
          exact: true,
        }),
      ).toBeVisible();
      const persisted = (await page.context().cookies()).find((item) => item.name === cookie.name);
      if (isRevoked) {
        expect(persisted).toBeUndefined();
        await expect(page.getByRole('button', { name: /^Account menu for /, includeHidden: true }))
          .toHaveCount(0);
      }
      else {
        expect(persisted?.httpOnly).toBe(true);
        expect(persisted?.value).not.toBe(expiredValue);
        expect((await page.request.get('/api/study-sets')).status()).toBe(200);
        await page.reload();
        await expect(
          page.getByRole('heading', { name: 'Study library', exact: true }),
        ).toBeVisible();
      }
    },
  );
}


test('sign-in waits for the authenticated layout before accepting study input', async ({ page }) => {
  await page.goto('/study');
  const refresh = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route('**/*', async route => {
    const request = route.request();
    if (new URL(request.url()).pathname === '/study' && request.headers().rsc === '1') {
      refresh.resolve();
      await release.promise;
    }
    await route.continue();
  });
  await page.getByLabel('Email').fill(`layout-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('student-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  try {
    await refresh.promise;
    await expect(page.getByRole('button', { name: 'Signing in…', exact: true })).toBeDisabled();
    await expect(page.getByLabel('New study set name')).toHaveCount(0);
  } finally {
    release.resolve();
  }
  await expect(page.getByLabel('New study set name')).toBeFocused();
  await page.getByLabel('New study set name').fill('Preserved after sign-in');
  await page.getByRole('button', { name: 'Create study set' }).click();
  await expect(page.getByRole('radio', { name: 'Paste notes' })).toBeVisible();
  await expect(page).toHaveURL(/view=materials/);
});
