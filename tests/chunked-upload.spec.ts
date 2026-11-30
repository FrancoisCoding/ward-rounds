import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const chunkBytes = 6 * 1024 * 1024;

for (const size of [4_000_000, 7_000_000]) {
  test(`uploads a ${size / 1_000_000} MB deck and keeps its slide reference`, async ({ page }) => {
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
        '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><a:t>Lecture objectives</a:t></p:sld>',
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
    await page.goto('/study');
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
    await page.getByText('1 source sections', { exact: true }).click();
    await expect(page.getByText('Slide 1 · Text extracted')).toBeVisible();
  });
}
