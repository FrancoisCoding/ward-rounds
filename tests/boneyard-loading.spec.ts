import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { captureWidths } from '../lib/skeleton-bones';
import { studySetSchema } from '../lib/study-contract';

const fixture = '/design-preview/skeletons';

test('captured overview matches real presentation across widths and sidebar states without API work', async ({
  page,
}, info) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) calls.push(request.url());
  });
  const widths =
    info.project.name === 'phone'
      ? [320, 390, 640]
      : info.project.name === 'tablet'
        ? [768, 1024]
        : [1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const state of ['expanded', 'collapsed']) {
      const query = '?sidebar=' + state;
      await page.goto(fixture + query);
      await page.evaluate(() => document.fonts.ready);
      const realHeight = await page
        .getByRole('main')
        .locator('[data-capture-content]')
        .evaluate((element) => element.getBoundingClientRect().height);
      const primaryPanel = await page
        .getByRole('main')
        .locator('[data-capture-content] > div > section')
        .first()
        .boundingBox();
      expect(primaryPanel).not.toBeNull();
      await page.goto(fixture + query + '&loading=1');
      const loading = page.getByRole('status', { name: 'Loading saved study work' });
      const frame = loading.locator('svg:visible');
      await expect(frame).toHaveCount(1);
      await expect(frame).toHaveAttribute('data-captured-width', String(width));
      const skeletonHeight = await frame.evaluate(
        (element) => element.getBoundingClientRect().height,
      );
      const heightTolerance = Math.max(32, realHeight * 0.03);
      expect(
        Math.abs(realHeight - skeletonHeight),
        width + 'px ' + state + ' overall layout',
      ).toBeLessThan(heightTolerance);
      const primaryBone = await frame.locator('.captured-bone-container').first().boundingBox();
      expect(primaryBone).not.toBeNull();
      if (primaryPanel && primaryBone) {
        expect(
          Math.abs(primaryPanel.width - primaryBone.width),
          'Primary panel width',
        ).toBeLessThan(2);
        expect(
          Math.abs(primaryPanel.height - primaryBone.height),
          'Primary panel height',
        ).toBeLessThan(Math.max(24, primaryPanel.height * 0.05));
      }
      await expect(loading.locator('rect').first()).toBeAttached();
      await expect(loading.getByRole('button')).toHaveCount(0);
      await expect(loading.getByRole('link')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (width === 390 || width === 1440) {
        await page.screenshot({
          path: info.outputPath('overview-' + width + '-' + state + '.png'),
        });
      }
    }
  }
  expect(calls).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
});

test('server HTML contains captured geometry without client measurement', async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: info.project.use.viewport ?? { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const response = await page.goto('http://127.0.0.1:3141' + fixture + '?loading=1');
    expect(response?.status()).toBe(200);
    const loading = page.locator('section[aria-label="Loading saved study work"]');
    await expect(loading.locator('svg')).toHaveCount(captureWidths.length * 2);
    await expect(loading.locator('rect').first()).toBeAttached();
    expect(await loading.textContent()).not.toContain('Example');
    await expect(loading.locator('a, button, input')).toHaveCount(0);
    if (!(await page.getByRole('status', { name: 'Opening your study space' }).isVisible())) {
      await expect(loading.locator('svg:visible')).toHaveCount(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await context.close();
  }
});

test('overview geometry respects motion preferences and falls back for unsupported capture hosts', async ({
  page,
}) => {
  await page.goto(fixture + '?loading=1');
  const bone = page.locator('svg:visible .captured-bone').first();
  const motion = page.locator('[data-motion]').first();
  await expect(motion).not.toHaveAttribute('data-motion', 'off');
  await motion.evaluate((element) => element.setAttribute('data-motion', 'off'));
  await expect(bone).toHaveCSS('animation-name', 'none');
  await motion.evaluate((element) => element.setAttribute('data-motion', 'reduced'));
  await expect(bone).toHaveCSS('animation-name', 'none');
  await motion.evaluate((element) => element.setAttribute('data-motion', 'full'));
  await expect(bone).toHaveCSS('animation-name', 'captured-bone-pulse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bone).toHaveCSS('animation-name', 'none');
  const response = await page.request.get(fixture, { headers: { host: 'example.invalid:3141' } });
  const body = await response.text();
  expect(body).not.toContain('data-capture-content');
});

test('overview keeps verified content during background refresh and loads fresh geometry on course change', async ({
  page,
}) => {
  await page.request.post('/api/session', {
    data: {
      email: 'bones-' + randomUUID() + '@example.test',
      password: 'student-test-password',
    },
  });
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'First private course' },
  });
  const first = studySetSchema.parse(await created.json());
  const next = await page.request.post('/api/study-sets', {
    data: { title: 'Second private course' },
  });
  const second = studySetSchema.parse(await next.json());
  let releaseRefresh: (() => void) | undefined;
  let shouldDelay = false;
  const delayed = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  await page.route('**/api/study-sets/*/overview', async (route) => {
    const isSecond = route.request().url().includes(second.id);
    if (shouldDelay || isSecond) await delayed;
    await route.fulfill({
      json: {
        hasMaterials: false,
        resume: null,
        dueDecks: [],
        readyQuiz: null,
        recent: [
          {
            id: randomUUID(),
            title: isSecond ? 'Second saved item' : 'First saved item',
            kind: 'source',
            createdAt: '2026-01-01T12:00:00Z',
          },
        ],
      },
    });
  });
  await page.goto('/study?view=overview&setId=' + first.id);
  await expect(page.getByText('First saved item', { exact: true })).toBeVisible();
  shouldDelay = true;
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await page.getByRole('link', { name: 'Materials', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
  const refresh = page.waitForRequest((request) => request.url().includes(first.id + '/overview'));
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await refresh;
  await expect(page.getByRole('status', { name: 'Refreshing saved study work' })).toBeVisible();
  await expect(page.getByText('First saved item', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading saved study work' })).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await page.getByRole('combobox', { name: 'Study set', exact: true }).click();
  await page.getByRole('option', { name: 'Second private course', exact: true }).click();
  const loading = page.getByRole('status', { name: 'Loading saved study work' });
  await expect(loading.locator('svg:visible')).toHaveCount(1);
  await expect(page.getByText('First saved item', { exact: true })).toHaveCount(0);
  releaseRefresh?.();
  await expect(page.getByText('Second saved item', { exact: true })).toBeVisible();
});
