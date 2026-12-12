import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const fixture = '/design-preview/skeletons';
for (const layout of [
  'discovery-featured',
  'discovery-search',
  'discovery-featured-guest',
  'discovery-search-guest',
]) {
  test(
    layout + ' matches the real form and cards across widths and sidebar states',
    async ({ page }, info) => {
      const apiCalls: string[] = [];
      page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url());
      });
      const widths =
        info.project.name === 'phone'
          ? [320, 390, 412, 640]
          : info.project.name === 'tablet'
            ? [768, 1024]
            : [1280, 1440];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        for (const sidebar of ['expanded', 'collapsed']) {
          const query = '?layout=' + layout + '&sidebar=' + sidebar;
          await page.goto(fixture + query);
          await page.evaluate(() => document.fonts.ready);
          const content = page.getByRole('main').locator('[data-capture-content]');
          const bounds = await content.boundingBox();
          const card = await content.locator('[data-slot=card]').first().boundingBox();
          expect(bounds).not.toBeNull();
          expect(card).not.toBeNull();
          await page.goto(fixture + query + '&loading=1');
          const loading = page.getByRole('status', { name: 'Loading quizzes', exact: true });
          await expect(loading).toHaveAttribute('data-captured-layout', layout);
          const frame = loading.locator('svg:visible');
          await expect(frame).toHaveCount(1);
          await expect(frame).toHaveAttribute('data-captured-width', String(width));
          const skeleton = await frame.boundingBox();
          expect(skeleton).not.toBeNull();
          if (bounds && skeleton && card) {
            expect(Math.abs(bounds.height - skeleton.height)).toBeLessThan(
              Math.max(48, bounds.height * 0.04),
            );
            const containers = await frame
              .locator('.captured-bone-container')
              .evaluateAll((elements) =>
                elements.map((element) => {
                  const box = element.getBoundingClientRect();
                  return { x: box.x, y: box.y, width: box.width, height: box.height };
                }),
              );
            expect(
              containers.some(
                (bone) =>
                  Math.abs(bone.x - skeleton.x - (card.x - bounds.x)) < 2 &&
                  Math.abs(bone.y - skeleton.y - (card.y - bounds.y)) < 48 &&
                  Math.abs(bone.width - card.width) < 2 &&
                  Math.abs(bone.height - card.height) < Math.max(24, card.height * 0.05),
              ),
            ).toBe(true);
          }
          await expect(loading.locator('a, button, input, select')).toHaveCount(0);
          await expect(loading).not.toContainText('Example');
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
          if (width === 390 || width === 1440)
            await page.screenshot({
              path: info.outputPath(layout + '-' + width + '-' + sidebar + '.png'),
            });
        }
      }
      expect(apiCalls).toEqual([]);
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
          .violations,
      ).toEqual([]);
    },
  );
}

for (const isSignedIn of [false, true]) {
  test(
    (isSignedIn ? 'member' : 'guest') +
      ' search streams inert geometry and recovers failed reads without writes',
    async ({ page, request }) => {
      if (isSignedIn)
        await page.request.post('/api/session', {
          data: {
            email: 'discovery-bones-' + randomUUID() + '@example.test',
            password: 'student-test-password',
          },
        });
      const query = 'waiting-' + randomUUID();
      const endpoint =
        'http://127.0.0.1:3139/test/gate?key=' + encodeURIComponent('discovery:' + query);
      const writes: string[] = [];
      page.on('request', (entry) => {
        if (new URL(entry.url()).pathname.startsWith('/api/') && entry.method() !== 'GET')
          writes.push(entry.url());
      });
      for (const fail of [false, true]) {
        expect((await request.put(endpoint, { data: { fail } })).ok()).toBe(true);
        try {
          await page.goto('/discover?q=' + query, { waitUntil: 'commit' });
          const loading = page.getByRole('status', { name: 'Loading quizzes', exact: true });
          await expect(loading).toHaveAttribute(
            'data-captured-layout',
            isSignedIn ? 'discovery-search' : 'discovery-search-guest',
          );
          await expect(loading.locator('svg:visible')).toHaveCount(1);
          await expect(loading.locator('a, button, input, select')).toHaveCount(0);
          await expect(
            page.getByRole('textbox', { name: 'Search quizzes', exact: true }),
          ).toHaveCount(0);
          expect(writes).toEqual([]);
        } finally {
          await request.delete(endpoint);
        }
        if (fail)
          await expect(
            page.getByRole('alert').filter({ hasText: 'Could not load quizzes.' }),
          ).toBeVisible();
        else
          await expect(
            page.getByRole('heading', { name: 'No quizzes found', exact: true }),
          ).toBeVisible();
      }
      await page.reload();
      await expect(
        page.getByRole('heading', { name: 'No quizzes found', exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Search quizzes', exact: true })).toHaveValue(
        query,
      );
      expect(writes).toEqual([]);
    },
  );
}
