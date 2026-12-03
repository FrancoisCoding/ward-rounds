import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const chunkBytes = 6 * 1024 * 1024;

for (const size of [4_000_000, 7_000_000]) {
  test(`uploads a ${size / 1_000_000} MB deck and keeps its slide reference`, async ({ page, request }) => {
    const signIn = await page.request.post('/api/session', {
      data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
    });
    expect(signIn.ok()).toBe(true);
    const set = await page.request.post('/api/study-sets', { data: { title: 'Large upload exam' } });
    const { id } = await set.json();
    const tooLarge = await page.request.post(`/api/study-sets/${id}/uploads`, {
      data: { id: randomUUID(), title: '', filename: 'Too large.pptx',
        byteCount: 50_000_001, replacesId: null },
    });
    expect(tooLarge.status()).toBe(400);

    const deck = zipSync({
      'ppt/presentation.xml': strToU8(
        '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst>'
        + '<p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
      ),
      'ppt/_rels/presentation.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>',
      ),
      'ppt/slides/slide1.xml': strToU8(
        '<p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r">'
        + '<a:t>Lecture objectives</a:t><a:blip r:embed="image"/>'
        + '<a:blip r:embed="secondImage"/></p:sld>',
      ),
      'ppt/slides/_rels/slide1.xml.rels': strToU8(
        '<Relationships><Relationship Id="image" Target="../media/chart.png"/>'
        + '<Relationship Id="secondImage" Target="../media/another.png"/></Relationships>',
      ),
      'ppt/media/chart.png': Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
      'ppt/media/another.png': Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
      'ppt/media/payload.bin': [new Uint8Array(size), { level: 0 }],
    });
    let transfers = 0;
    const offsets: number[] = [];
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('/upload/resumable/sign')) {
        transfers += 1;
      }
      if (request.method() === 'PATCH' && request.url().includes('/upload/resumable/sign/')) {
        offsets.push(Number(request.headers()['upload-offset']));
      }
    });
    await page.goto('/study?view=materials');
    await expect(page.getByText('Up to 50 MB per file.', { exact: false })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'Large lecture.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer: Buffer.from(deck),
    });
    await page.getByRole('button', { name: 'Add source', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Large lecture.pptx' })).toBeChecked();
    expect(transfers).toBe(1);
    expect(offsets).toEqual(size > chunkBytes ? [chunkBytes, chunkBytes] : []);
    await page.getByText('1 source section', { exact: true }).click();
    await expect(page.getByText('Slide 1 · Text extracted')).toBeVisible();
    if (size > chunkBytes) {
      const openSource = page.getByRole('link', { name: 'Open source' });
      const originalHref = await openSource.getAttribute('href');
      await page.getByRole('button', { name: 'Rename source Large lecture.pptx' }).click();
      await page.getByRole('textbox', { name: 'Source title', exact: true })
        .fill('Renamed lecture');
      await page.getByRole('button', { name: 'Save title' }).click();
      await expect(page.getByRole('checkbox', { name: 'Renamed lecture' })).toBeChecked();
      expect(await openSource.getAttribute('href')).toBe(originalHref);
      await openSource.click();
      await expect(page.getByRole('heading', { name: 'Renamed lecture' })).toBeVisible();
      await page.getByRole('button', { name: 'Show slide images' }).click();
      const image = page.getByRole('img', { name: 'Image 1 from slide 1' });
      await expect(image).toHaveJSProperty('naturalWidth', 1);
      await expect(page.getByRole('link', { name: 'Open slide image at full size' })).toBeVisible();

      const source = new URL(page.url()).pathname.split('/').at(-1);
      const diagramPath = `/api/study-sources/${source}/diagram?position=1`;
      const anonymous = await request.get(diagramPath);
      expect(anonymous.status()).toBe(401);
      const other = await request.post('/api/session', {
        data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
      });
      expect(other.ok()).toBe(true);
      expect((await request.get(diagramPath)).status()).toBe(404);
      const rejected = await request.patch(`/api/study-sets/${id}`, {
        data: { id: source, title: 'Other account title' },
      });
      expect(rejected.status()).toBe(404);

      const pending = Promise.withResolvers<void>();
      await page.route('**/diagram?position=1&index=1', async route => {
        await pending.promise;
        await route.fulfill({ status: 503, json: { error: 'Diagram unavailable.' } });
      });
      const next = page.getByRole('button', { name: 'Next image' });
      await next.focus();
      await page.keyboard.press('Enter');
      try {
        await expect(page.getByRole('status').filter({ hasText: 'Loading image' })).toBeVisible();
        await expect(next).toBeFocused();
      } finally {
        pending.resolve();
      }
      await expect(page.getByRole('status').filter({ hasText: 'Diagram unavailable.' }))
        .toBeVisible();
      await expect(next).toBeFocused();
      const previous = page.getByRole('button', { name: 'Previous image' });
      await page.keyboard.press('Shift+Tab');
      await expect(previous).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(image).toHaveJSProperty('naturalWidth', 1);
      await expect(previous).toBeFocused();

      await page.keyboard.press('Tab');
      await expect(next).toBeFocused();
      await page.keyboard.press('Enter');
      const errorStatus = page.getByRole('status').filter({ hasText: 'Diagram unavailable.' });
      await expect(errorStatus).toBeVisible();
      await page.unroute('**/diagram?position=1&index=1');
      const retry = page.getByRole('button', { name: 'Try image again' });
      await retry.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('img', { name: 'Image 2 from slide 1' }))
        .toHaveJSProperty('naturalWidth', 1);
      await expect(page.getByRole('status').filter({ hasText: 'Image 2 of 2' })).toBeFocused();
    }
  });
}
