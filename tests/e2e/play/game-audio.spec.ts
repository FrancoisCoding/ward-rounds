import { expect, test, type Page } from '@playwright/test';
import type { IAttemptView } from '../../../lib/ward-contract';

interface IAudioEvent {
  duration: number;
  offset: number;
  looping: boolean;
  state: AudioContextState;
}

declare global {
  interface Window {
    wardAudioProbe: { started: IAudioEvent[]; stopped: number[] };
  }
}

async function observePlayback(page: Page) {
  await page.addInitScript(() => {
    window.wardAudioProbe = { started: [], stopped: [] };
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      if (this.buffer)
        window.wardAudioProbe.started.push({
          duration: this.buffer.duration,
          offset,
          looping: this.loop,
          state: this.context.state,
        });
      if (duration === undefined) start.call(this, when, offset);
      else start.call(this, when, offset, duration);
    };
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      if (this.buffer) window.wardAudioProbe.stopped.push(this.buffer.duration);
      stop.call(this, when);
    };
  });
}

async function expectCue(page: Page, offset: number) {
  await expect
    .poll(() =>
      page.evaluate(
        (value) =>
          window.wardAudioProbe.started.some(
            (event) =>
              Math.abs(event.duration - 2.2) < 0.01 &&
              Math.abs(event.offset - value) < 0.01 &&
              event.state === 'running',
          ),
        offset,
      ),
    )
    .toBe(true);
}

test('audio failure preserves gameplay and supports a deliberate retry', async ({ page }) => {
  await observePlayback(page);
  await page.route('**/audio/*.wav', (route) => route.abort());
  await page.goto('/sample');
  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await expect(page.getByText('Sound is unavailable.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
  await page.unroute('**/audio/*.wav');
  await page.getByRole('button', { name: 'Retry sound' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.wardAudioProbe.started.some((event) => event.duration === 8)),
    )
    .toBe(true);
  await expect(page.getByRole('button', { name: 'Retry sound' })).toHaveCount(0);
});
