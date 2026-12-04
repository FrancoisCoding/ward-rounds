import { expect, type APIResponse, type Response } from '@playwright/test';

/** Check unavailable streamed pages as well as responses resolved before headers are sent. */
export async function expectUnavailablePage(response: APIResponse | Response | null) {
  if (!response) throw new Error('Expected a page response.');
  expect([200, 404]).toContain(response.status());
  const html = await response.text();
  expect(html).toContain('Page not found');
  expect(html).toMatch(/name="robots" content="noindex/);
}
