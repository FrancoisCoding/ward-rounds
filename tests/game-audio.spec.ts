import { expect, test, type Page } from '@playwright/test';
import type { IAttemptView } from '../lib/ward-contract';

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

test('plays decoded music and distinct feedback cues, then unloads audio on navigation', async ({
  page,
}) => {
  await observePlayback(page);
  const files: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/audio/')) files.push(request.url());
  });
  await page.goto('/sample');
  expect(files).toEqual([]);
  await page.getByRole('radio', { name: /Document/ }).check();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.wardAudioProbe.started.some(
          (event) => event.duration === 8 && event.looping && event.state === 'running',
        ),
      ),
    )
    .toBe(true);
  await expectCue(page, 0);
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeFocused();
  await expectCue(page, 1);
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('checkbox', { name: 'New confusion', exact: true }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Partial credit', exact: true })).toBeFocused();
  await expectCue(page, 1.6);
  await page.getByRole('button', { name: 'Next question' }).click();
  for (const [blank, answer] of [
    [1, 'Oxygen saturation'],
    [2, 'Baseline findings'],
  ] as const) {
    await page.getByRole('combobox', { name: 'Blank ' + blank, exact: true }).click();
    await page.getByRole('option', { name: answer, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Response saved' })).toBeFocused();
  expect(
    await page.evaluate(() =>
      window.wardAudioProbe.started.some(
        (event) => Math.abs(event.duration - 2.2) < 0.01 && Math.abs(event.offset - 0.3) < 0.01,
      ),
    ),
  ).toBe(false);
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: 'Ineffective breathing pattern' }).check();
  for (const name of [
    'Stay with the patient',
    'Escalate the change promptly',
    'Breathing effort',
    'Oxygen saturation trend',
  ]) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.getByRole('button', { name: 'Continue case' }).click();
  await page.getByRole('radio', { name: /Reassess breathing/ }).check();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Case review' })).toBeFocused();
  await expectCue(page, 0.3);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    )
    .toBe(1);
  expect(
    await page.evaluate(
      () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
    ),
  ).toBe(0);
  await expect(page.getByRole('main').locator('[data-accent]')).toHaveCount(0);
  await page.getByRole('button', { name: 'See results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ward results', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.wardAudioProbe.stopped.includes(8)))
    .toBe(true);
  await expect(page.getByRole('main').locator('[data-accent]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Replay round', exact: true }).click();
  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    )
    .toBe(2);
  const stopped = await page.evaluate(() => window.wardAudioProbe.stopped.length);
  await page.getByRole('link', { name: 'Ward Rounds', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect
    .poll(() => page.evaluate(() => window.wardAudioProbe.stopped.length))
    .toBeGreaterThan(stopped);
});

test('waits for interactive play before accepting the first answer', async ({ page }) => {
  await observePlayback(page);
  let releaseScripts: () => void = () => {};
  const scriptsReady = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  await page.route('**/_next/static/**/*.js', async (route) => {
    await scriptsReady;
    await route.continue();
  });
  try {
    await page.goto('/sample', { waitUntil: 'commit' });
    await expect(page.getByRole('status').filter({ hasText: 'Loading your ward' })).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
  } finally {
    releaseScripts();
  }
  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.wardAudioProbe.started.some(
          (event) => event.duration === 8 && event.looping && event.state === 'running',
        ),
      ),
    )
    .toBe(true);
});

test('remembers mute, volume and ticking without loading audio in muted play', async ({ page }) => {
  await observePlayback(page);
  await page.goto('/sample');
  const controls = page.getByRole('region', { name: 'Game audio' });
  await controls.getByRole('button', { name: 'Mute game audio', exact: true }).click();
  await controls.getByText('Sound options', { exact: true }).click();
  await controls.getByRole('checkbox', { name: 'Timer ticking' }).check();
  await controls.getByRole('slider', { name: 'Volume', exact: true }).fill('10');
  await page.reload();
  await expect(controls.getByRole('button', { name: 'Unmute game audio' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await controls.getByText('Sound options', { exact: true }).click();
  await expect(controls.getByRole('checkbox', { name: 'Timer ticking' })).toBeChecked();
  await expect(controls.getByRole('slider', { name: 'Volume', exact: true })).toHaveValue('10');
  await page.getByRole('radio', { name: /Assess breathing/ }).check();
  expect(await page.evaluate(() => window.wardAudioProbe.started)).toEqual([]);
  await controls.getByRole('button', { name: 'Unmute game audio' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.wardAudioProbe.started.some((event) => event.duration === 8)),
    )
    .toBe(true);
  expect(
    await page.evaluate(() => window.wardAudioProbe.started.some((event) => event.duration === 1)),
  ).toBe(false);
});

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

test('ticking follows the saved timer, stops for pause and submission, and music follows mute', async ({
  page,
}) => {
  await observePlayback(page);
  const quizId = '30000000-0000-4000-8000-000000000001';
  const attemptId = '30000000-0000-4000-8000-000000000002';
  const attempt: IAttemptView = {
    id: attemptId,
    quizId,
    wardIndex: 0,
    isPreviousLayout: false,
    title: 'Audio practice',
    cursor: 0,
    questionCount: 2,
    scoredQuestionCount: 2,
    questionStartedAt: null,
    questionElapsedMs: 0,
    completedAt: null,
    score: null,
    accuracyPoints: 0,
    speedPoints: 0,
    totalPoints: 0,
    usesSpeedPoints: true,
    isPaused: false,
    feedback: null,
    question: {
      id: 'q1',
      topic: 'Cues',
      format: 'multiple_choice',
      prompt: 'Which cue is new?',
      choices: [
        { id: 'a', text: 'A new symptom' },
        { id: 'b', text: 'The schedule' },
      ],
    },
  };
  await page.route('**/api/quizzes/' + quizId + '/wards', (route) =>
    route.fulfill({
      json:
        route.request().method() === 'POST'
          ? { id: attemptId }
          : {
              title: 'Audio practice',
              difficulty: 'easy',
              previousAttempts: [],
              wards: [
                {
                  index: 0,
                  title: 'Cues',
                  questionCount: 2,
                  scoredQuestionCount: 2,
                  isUnlocked: true,
                  hasFinished: false,
                  bestScore: null,
                  activeAttemptId: null,
                },
              ],
            },
    }),
  );
  let hasFailedAnswer = true;
  let releaseAnswer: () => void = () => {};
  const saving = new Promise<void>((resolve) => {
    releaseAnswer = resolve;
  });
  await page.route('**/api/quizzes/' + quizId + '/wards?**', (route) =>
    route.fulfill({
      json: {
        bestPoints: 394,
        hasOlderAttempts: false,
        recentAttempts: [],
      },
    }),
  );
  await page.route('**/api/quiz-attempts/' + attemptId + '**', async (route) => {
    if (route.request().method() === 'PATCH') {
      const input: { action: string } = route.request().postDataJSON();
      if (input.action === 'pause') attempt.isPaused = true;
      if (input.action === 'resume') attempt.isPaused = false;
      if (input.action === 'answer' && hasFailedAnswer) {
        await saving;
        return route.fulfill({
          status: 503,
          json: { error: 'Could not save this answer. Retry it.' },
        });
      }
      if (input.action === 'advance') {
        if (attempt.cursor === 1) {
          attempt.completedAt = new Date().toISOString();
          attempt.score = 100;
        } else {
          attempt.cursor = 1;
          attempt.feedback = null;
          attempt.question = { ...attempt.question, id: 'q2', prompt: 'Which action is next?' };
        }
      }
      if (input.action === 'answer') {
        attempt.accuracyPoints += 100;
        attempt.speedPoints += 97;
        attempt.totalPoints = attempt.accuracyPoints + attempt.speedPoints;
        attempt.feedback = {
          questionId: attempt.question.id,
          choiceIds: ['a'],
          response: '',
          score: 100,
          elapsedMs: 1000,
          speedPoints: 97,
          correctChoiceIds: ['a'],
          rationale: 'Check changed cues.',
          tip: 'Compare with baseline.',
          citations: [],
          rubric: [],
        };
      }
    }
    await route.fulfill({ json: attempt });
  });
  await page.goto('/solo?quizId=' + quizId);
  await page.getByRole('checkbox', { name: 'Timer ticking' }).check();
  await page.getByRole('button', { name: 'Start ward', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Which cue is new?' })).toBeFocused();
  await expect
    .poll(() =>
      page.evaluate(() => window.wardAudioProbe.started.some((event) => event.duration === 8)),
    )
    .toBe(true);
  await page.getByRole('radio', { name: 'A new symptom' }).check();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 1).length,
      ),
    )
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause timer' }).click();
  await expect(page.getByRole('button', { name: 'Resume timer' })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.stopped.filter((duration) => duration === 1).length,
      ),
    )
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Resume timer' }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 1).length,
      ),
    )
    .toBeGreaterThan(1);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    )
    .toBe(2);
  const resumed = await page.evaluate(
    () => window.wardAudioProbe.started.filter((event) => event.duration === 8).at(-1)?.offset,
  );
  expect(resumed).toBeGreaterThan(0);
  const musicStops = await page.evaluate(
    () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
  );
  await page.getByRole('button', { name: 'Check answer' }).click();
  try {
    await expect(page.getByRole('button', { name: 'Saving answer…', exact: true })).toBeDisabled();
    expect(
      await page.evaluate(
        () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
      ),
    ).toBe(musicStops);
    expect(
      await page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    ).toBe(2);
  } finally {
    releaseAnswer();
  }
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not save this answer. Retry it.' }),
  ).toBeVisible();
  hasFailedAnswer = false;
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.stopped.filter((duration) => duration === 1).length,
      ),
    )
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Which action is next?', exact: true }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
    ),
  ).toBe(musicStops);
  expect(
    await page.evaluate(
      () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
    ),
  ).toBe(2);
  await page.getByRole('button', { name: 'Mute game audio', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
      ),
    )
    .toBeGreaterThan(musicStops);
  await page.getByRole('button', { name: 'Unmute game audio', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    )
    .toBe(3);
  const beforeComplete = await page.evaluate(
    () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
  );
  await page.getByRole('radio', { name: 'A new symptom', exact: true }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'See results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ward cleared', exact: true })).toBeFocused();
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
      ),
    )
    .toBeGreaterThan(beforeComplete);
  await expect(page.getByRole('main').locator('[data-accent]')).toHaveCount(0);
});

test('repeated interactions while music loads create only one background loop', async ({
  page,
}) => {
  await observePlayback(page);
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/audio/first-shift.wav', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto('/sample');
  try {
    await page.getByRole('radio', { name: /Assess breathing/ }).check();
    await page.getByRole('radio', { name: /Document/ }).check();
    await page.getByRole('radio', { name: /Assess breathing/ }).check();
    await page.getByText('Sound options', { exact: true }).click();
    await page.getByRole('slider', { name: 'Volume', exact: true }).fill('35');
    expect(
      await page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    ).toBe(0);
  } finally {
    release();
  }
  await expect
    .poll(() =>
      page.evaluate(
        () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
      ),
    )
    .toBe(1);
  await page.getByRole('radio', { name: /Document/ }).check();
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Not quite', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  expect(
    await page.evaluate(
      () => window.wardAudioProbe.started.filter((event) => event.duration === 8).length,
    ),
  ).toBe(1);
  expect(
    await page.evaluate(
      () => window.wardAudioProbe.stopped.filter((duration) => duration === 8).length,
    ),
  ).toBe(0);
});
