import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { activityKindHeader, activityStatusHeader } from '../lib/study-activities';
import type { TActivityDetail } from '../lib/study-activity-views';
import { captureWidths } from '../lib/skeleton-bones';

interface IActivityStreamWindow extends Window {
  releaseActivityBody?: (body?: string) => void;
  activityReads?: number;
  activityWrites?: number;
}

function reviewFixture(): TActivityDetail {
  const id = randomUUID();
  const cards = ['Private review term', 'Private second term', 'Private third term'].map(
    (front) => ({
      id: randomUUID(),
      note_id: randomUUID(),
      kind: 'basic',
      front,
      is_suspended: false,
    }),
  );
  return {
    id,
    study_set_id: randomUUID(),
    title: 'Private vocabulary deck',
    description: '',
    kind: 'vocabulary',
    status: 'completed',
    revision: 0,
    created_at: '2026-01-01T12:00:00Z',
    error_message: null,
    coverage: [],
    variants: ['basic'],
    cases: [],
    attempts: [],
    notes: { items: [], total: 3, page: 1 },
    cards,
    queue: {
      due: 0,
      upcoming: 0,
      new: 3,
      nextDue: null,
      events: 0,
      cards: 0,
      remaining: 20,
      day: '2026-12-06',
      preferences: { timezone: 'UTC', newLimit: 20, isConfigured: true },
      card: {
        id: cards[0].id,
        noteId: cards[0].note_id,
        front: cards[0].front,
        kind: 'basic',
        revision: 0,
      },
    },
  };
}
async function signIn(page: Page) {
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: 'review-loading-' + randomUUID() + '@example.test',
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
}
async function streamActivity(
  page: Page,
  detail: TActivityDetail,
  metadata = { kind: 'vocabulary', status: 'completed' },
  responseStatus = 200,
) {
  await page.addInitScript(
    ({ data, metadata, responseStatus, kindHeader, statusHeader }) => {
      const originalFetch = window.fetch.bind(window);
      const state = window as IActivityStreamWindow;
      state.activityReads = 0;
      state.activityWrites = 0;
      window.fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString(), location.href);
        if (url.pathname !== '/api/study-activities/' + data.id) return originalFetch(input, init);
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        if (method !== 'GET') {
          state.activityWrites = (state.activityWrites ?? 0) + 1;
          return new Response('{"saved":true}', {
            headers: { 'Content-Type': 'application/json' },
          });
        }
        state.activityReads = (state.activityReads ?? 0) + 1;
        let hasClosed = false;
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            state.releaseActivityBody = (override) => {
              if (hasClosed) return;
              hasClosed = true;
              controller.enqueue(new TextEncoder().encode(override ?? JSON.stringify(data)));
              controller.close();
            };
          },
        });
        return new Response(body, {
          status: responseStatus,
          headers: {
            'Content-Type': 'application/json',
            [kindHeader]: metadata.kind,
            [statusHeader]: metadata.status,
          },
        });
      };
    },
    {
      data: detail,
      metadata,
      responseStatus,
      kindHeader: activityKindHeader,
      statusHeader: activityStatusHeader,
    },
  );
}
async function release(page: Page, body?: string, minimumRead = 1) {
  await expect.poll(() => page.evaluate(() =>
    (window as IActivityStreamWindow).activityReads ?? 0)).toBeGreaterThanOrEqual(minimumRead);
  await page.evaluate(
    (value) => (window as IActivityStreamWindow).releaseActivityBody?.(value),
    body,
  );
}

test('vocabulary review bones match the live card and list with both sidebar states', async ({
  page,
}, info) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) calls.push(request.url());
  });
  for (const sidebar of ['expanded', 'collapsed']) {
    const base = '/design-preview/skeletons?layout=vocabulary-review&sidebar=' + sidebar;
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    const content = page.getByRole('main').locator('[data-capture-content]');
    const real = await content.boundingBox();
    const card = await content.locator('[data-side=prompt]').boundingBox();
    await page.goto(base + '&loading=1');
    const loading = page.getByRole('status', { name: 'Loading study activity', exact: true });
    await expect(loading).toHaveAttribute('data-captured-layout', 'vocabulary-review');
    const frame = loading.locator('svg:visible');
    await expect(frame).toHaveCount(1);
    const width = page.viewportSize()?.width ?? 1280;
    await expect(frame).toHaveAttribute(
      'data-captured-width',
      String(captureWidths.filter((candidate) => candidate <= width).at(-1)),
    );
    const skeleton = await frame.boundingBox();
    expect(real).not.toBeNull();
    expect(card).not.toBeNull();
    expect(skeleton).not.toBeNull();
    if (real && card && skeleton) {
      expect(Math.abs(real.height - skeleton.height)).toBeLessThan(
        Math.max(48, real.height * 0.04),
      );
      const bones = await frame.locator('rect').evaluateAll((elements) =>
        elements.map((element) => {
          const bounds = element.getBoundingClientRect();
          return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
        }),
      );
      expect(
        bones.some(
          (bone) =>
            Math.abs(bone.width - card.width) < 2 &&
            Math.abs(bone.height - card.height) < 3 &&
            Math.abs(bone.y - skeleton.y - (card.y - real.y)) < 48,
        ),
      ).toBe(true);
    }
    await expect(loading.getByRole('button')).toHaveCount(0);
    await expect(loading.getByRole('textbox')).toHaveCount(0);
    await expect(loading).not.toContainText('Example');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: info.outputPath('review-' + sidebar + '.png') });
  }
  expect(calls).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
});

test('completed vocabulary metadata selects inert review geometry while its body downloads', async ({
  page,
}) => {
  await signIn(page);
  const detail = reviewFixture();
  await streamActivity(page, detail);
  await page.goto('/study/activities/' + detail.id);
  try {
    const loading = page.getByRole('status', { name: 'Loading study activity', exact: true });
    await expect(loading).toHaveAttribute('data-captured-layout', 'vocabulary-review');
    await expect(loading.locator('svg:visible')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Flip to reveal/ })).toHaveCount(0);
    await expect(page.getByText('Private review term', { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => (window as IActivityStreamWindow).activityWrites)).toBe(0);
  } finally {
    await release(page);
  }
  await expect(page.getByRole('heading', { name: detail.title, exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Flip to reveal answer for Private review term' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'All cards (3)', exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as IActivityStreamWindow).activityWrites)).toBe(0);
});

test('unknown, queued, and scenario metadata stay neutral and never decide the real activity type', async ({
  page,
}) => {
  await signIn(page);
  const detail = reviewFixture();
  for (const metadata of [
    { kind: 'scenario', status: 'completed' },
    { kind: 'vocabulary', status: 'queued' },
    { kind: 'invalid', status: 'completed' },
  ]) {
    const activityPage = await page.context().newPage();
    try {
      await streamActivity(activityPage, detail, metadata);
      await activityPage.goto('/study/activities/' + detail.id);
      try {
        const loading = activityPage.getByRole('status', {
          name: 'Loading study activity',
          exact: true,
        });
        await expect(loading).toBeVisible();
        await expect(loading).not.toHaveAttribute('data-captured-layout');
      } finally {
        await release(activityPage);
      }
      await expect(
        activityPage.getByRole('heading', { name: detail.title, exact: true }),
      ).toBeVisible();
    } finally {
      await activityPage.close();
    }
  }
});

test('invalid downloaded bodies expose a retry and error responses cannot activate review metadata', async ({
  page,
}) => {
  await signIn(page);
  const detail = reviewFixture();
  await streamActivity(page, detail);
  await page.goto('/study/activities/' + detail.id);
  await expect(page.locator('[data-captured-layout=vocabulary-review]:visible')).toHaveCount(1);
  await release(page, '{"invalid":true}');
  await expect(page.getByRole('alert').filter({ hasText: 'invalid response' })).toBeVisible();
  await page.getByRole('button', { name: 'Reload activity', exact: true }).click();
  await expect(page.locator('[data-captured-layout=vocabulary-review]:visible')).toHaveCount(1);
  await release(page, undefined, 2);
  await expect(page.getByRole('heading', { name: detail.title, exact: true })).toBeVisible();
  const errorPage = await page.context().newPage();
  try {
    await streamActivity(errorPage, detail, { kind: 'vocabulary', status: 'completed' }, 401);
    await errorPage.goto('/study/activities/' + detail.id);
    try {
      const loading = errorPage.getByRole('status', {
        name: 'Loading study activity',
        exact: true,
      });
      await expect(loading).toBeVisible();
      await expect(loading).not.toHaveAttribute('data-captured-layout');
    } finally {
      await release(errorPage, '{"error":"Sign in first."}');
    }
    await expect(errorPage.getByRole('alert').filter({ hasText: 'Sign in first.' })).toBeVisible();
  } finally {
    await errorPage.close();
  }
});

test('unauthenticated activity errors contain no presentation metadata', async ({ request }) => {
  const response = await request.get('/api/study-activities/' + randomUUID());
  expect(response.status()).toBe(401);
  expect(response.headers()[activityKindHeader.toLowerCase()]).toBeUndefined();
  expect(response.headers()[activityStatusHeader.toLowerCase()]).toBeUndefined();
  expect(response.headers()['cache-control']).toContain('no-store');
});
