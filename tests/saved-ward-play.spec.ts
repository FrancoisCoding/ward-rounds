import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { IAttemptView, TCompletedReviewItem } from '../lib/ward-contract';

const quizId = '20000000-0000-4000-8000-000000000001';
const attemptId = '20000000-0000-4000-8000-000000000002';

test('counts up, resumes the score after reload, and shows recent attempts',
  async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => localStorage.setItem('ward-rounds-motion-v1', 'full'));
    let hasStarted = false;
    const reviewItems: TCompletedReviewItem[] = [];
    const attempt: IAttemptView = {
      id: attemptId, quizId, wardIndex: 0, isPreviousLayout: false,
      title: 'Assessment', cursor: 0, questionCount: 2,
      questionStartedAt: null, questionElapsedMs: null, completedAt: null, score: null,
      scoredQuestionCount: 2,
      accuracyPoints: 0, speedPoints: 0, totalPoints: 0, usesSpeedPoints: true,
      question: { id: 'question-1', topic: 'Assessment', format: 'multiple_choice',
        prompt: 'Which cue is new?', choices: [
          { id: 'choice-1', text: 'A new symptom' }, { id: 'choice-2', text: 'The posted schedule' },
        ] },
      feedback: null,
    };
    await page.route(`**/api/quizzes/${quizId}/wards`, async route => {
      if (route.request().method() === 'POST') {
        const input = route.request().postDataJSON();
        expect(input.wardIndex).toBe(0);
        attempt.questionStartedAt = new Date().toISOString();
        hasStarted = true;
        await route.fulfill({ status: 201, json: { id: attemptId } });
        return;
      }
      await route.fulfill({ json: { title: 'Clinical cues practice', difficulty: 'easy',
        previousAttempts: [], wards: [
        { index: 0, title: 'Assessment', questionCount: 2, scoredQuestionCount: 2,
          isUnlocked: true, hasFinished: Boolean(attempt.completedAt),
          bestScore: attempt.score, activeAttemptId: hasStarted && !attempt.completedAt
            ? attemptId : null },
        { index: 1, title: 'Teaching', questionCount: 2, scoredQuestionCount: 2,
          isUnlocked: Boolean(attempt.completedAt), hasFinished: false,
          bestScore: null, activeAttemptId: null },
      ] } });
    });
    const scoreboardPath = `/api/quizzes/${quizId}/wards\\?board=0`;
    await page.route(new RegExp(`${scoreboardPath}&page=0&attempt=${attemptId}$`), route =>
      route.fulfill({ json: { bestPoints: 320, hasOlderAttempts: true, recentAttempts: [
        { id: attemptId, accuracy: 100, points: 320, completedAt: new Date().toISOString() },
      ] } }),
    );
    await page.route(new RegExp(`${scoreboardPath}&page=1&attempt=${attemptId}$`), route =>
      route.fulfill({ json: { bestPoints: 320, hasOlderAttempts: false, recentAttempts: [
        { id: quizId, accuracy: 80, points: null, completedAt: '2025-01-01T12:00:00Z' },
      ] } }),
    );
    await page.route(new RegExp(`/api/quiz-attempts/${attemptId}\\?quizId=${quizId}$`),
      async route => {
      if (!attempt.feedback && attempt.questionStartedAt) {
        attempt.questionElapsedMs = Date.now() - Date.parse(attempt.questionStartedAt);
      }
      if (route.request().method() === 'PATCH') {
        const input = route.request().postDataJSON();
        expect(input.questionId).toBe(attempt.question.id);
        if (input.action === 'answer') {
          expect(input.choiceIds).toEqual(['choice-1']);
          attempt.feedback = {
            questionId: attempt.question.id, choiceIds: input.choiceIds, response: '', score: 100,
            elapsedMs: 12000, speedPoints: 60,
            rubric: [], correctChoiceIds: ['choice-1'],
            rationale: 'Assess the change from baseline.', tip: 'Find what changed.',
            citations: [{ sourceId: quizId, sourceTitle: 'Lecture notes', position: 1,
              label: 'Notes', evidence: 'Assess the change from baseline.' }],
          };
          reviewItems.push({ position: attempt.cursor + 1, question: attempt.question,
            feedback: attempt.feedback });
          attempt.accuracyPoints += 100;
          attempt.speedPoints += 60;
          attempt.totalPoints = attempt.accuracyPoints + attempt.speedPoints;
        } else if (attempt.cursor === 0) {
          attempt.cursor = 1;
          attempt.question = { ...attempt.question, id: 'question-2', prompt: 'What changed?' };
          attempt.feedback = null;
        } else {
          attempt.completedReview = reviewItems;
          attempt.score = 100;
          attempt.completedAt = new Date().toISOString();
        }
      }
      await route.fulfill({ json: attempt });
    });

    let savedExcerpt: { excerpt: string; questionId: string } | null = null;
    await page.route('**/api/quizzes/' + quizId + '/highlights', async route => {
      if (route.request().method() === 'PATCH') {
        const { excerpt, questionId } = route.request().postDataJSON();
        savedExcerpt = { excerpt, questionId };
      }
      return route.fulfill({ json: savedExcerpt ? [savedExcerpt] : [] });
    });
    await page.clock.setFixedTime(new Date('2033-01-01T12:00:00Z'));
    await page.goto(`/play/${quizId}?gameMode=normal`);
    await expect(page).toHaveURL(new RegExp(`/solo\\?quizId=${quizId}$`));
    await expect(page.getByText('Ward 1 · 2 questions')).toBeVisible();
    await expect(page.getByText('Locked')).toBeVisible();
    await page.getByRole('button', { name: 'Start ward' }).click();
    await expect(page.getByRole('heading', { name: 'Which cue is new?' })).toBeFocused();
    const timer = page.getByRole('timer', { name: 'Elapsed time' });
    await expect(timer).toBeVisible();
    await expect(timer).not.toHaveText('0:00', { timeout: 3000 });
    await page.reload();
    await expect(timer).toBeVisible();
    await expect(timer).not.toHaveText('0:00');
    await expect(page.getByRole('navigation', { name: 'Quiz navigation' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Exit ward', exact: true })).toHaveAttribute('href', '/solo?quizId=' + quizId);
    const choice = page.getByRole('radio', { name: 'A new symptom' });
    await choice.check();
    const sound = page.getByRole('region', { name: 'Game audio' });
    await sound.getByText('Sound options', { exact: true }).click();
    await expect(sound.getByRole('slider', { name: 'Volume', exact: true })).toBeVisible();
    await sound.getByText('Sound options', { exact: true }).click();
    await expect(choice).toBeChecked();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
    await expect(timer).toHaveText('0:12');
    const totals = page.getByRole('region', { name: 'Current score', exact: true });
    await expect(totals.getByText('Points', { exact: true })).toBeVisible();
    await expect(totals.getByRole('definition')).toHaveCount(1);
    await expect(page.getByText('Accuracy points', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Speed points', { exact: true })).toHaveCount(0);
    const scoreBounds = await totals.boundingBox();
    const questionBounds = await page.getByRole('region', { name: 'Which cue is new?', exact: true })
      .boundingBox();
    expect(scoreBounds).not.toBeNull();
    expect(questionBounds).not.toBeNull();
    if (scoreBounds && questionBounds) {
      if ((page.viewportSize()?.width ?? 0) >= 1024) {
        expect(scoreBounds.x).toBeGreaterThanOrEqual(questionBounds.x + questionBounds.width);
        expect(scoreBounds.y).toBe(questionBounds.y);
        expect(questionBounds.width).toBeGreaterThanOrEqual(640);
      } else expect(scoreBounds.y + scoreBounds.height).toBeLessThanOrEqual(questionBounds.y);
    }
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await expect(totals.locator('dd .sr-only')).toHaveText(['160']);
    await expect(timer.locator('number-flow-react')).toHaveCount(0);
    await expect.poll(() => totals.evaluate(element =>
      Array.from(element.querySelectorAll('number-flow-react')).flatMap(number =>
        Array.from(number.shadowRoot?.querySelectorAll('*') ?? []).flatMap(part => part.getAnimations())
          .filter(animation => animation.playState === 'running')).length)).toBeGreaterThan(0);
    await totals.evaluate(element => {
      for (const number of element.querySelectorAll('number-flow-react')) {
        for (const part of number.shadowRoot?.querySelectorAll('*') ?? []) {
          for (const animation of part.getAnimations()) {
            if (animation.playState === 'running') animation.updatePlaybackRate(.01);
          }
        }
      }
    });
    const motion = page.getByRole('banner').getByRole('group', { name: 'Motion settings' });
    await motion.getByRole('button', { name: 'Motion: full', exact: true }).click();
    await motion.getByRole('radio', { name: 'Motion off', exact: true }).check();
    await motion.getByRole('button', { name: 'Motion: off', exact: true }).click();
    await expect.poll(() => totals.evaluate(element =>
      Array.from(element.querySelectorAll('number-flow-react')).flatMap(number =>
        Array.from(number.shadowRoot?.querySelectorAll('*') ?? []).flatMap(part => part.getAnimations())
          .filter(animation => animation.playState === 'running')).length)).toBe(0);
    await expect(timer).toHaveText('0:12');
    await page.reload();
    await expect(page.getByRole('link', { name: 'Lecture notes · Notes', exact: true })).toBeVisible();
    await expect(totals.locator('dd .sr-only')).toHaveText(['160']);
    await expect(totals.locator('number-flow-react')).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath('quiz-points.png'), fullPage: true });
    expect(await totals.evaluate(element => Array.from(element.querySelectorAll('number-flow-react'))
      .flatMap(number => Array.from(number.shadowRoot?.querySelectorAll('*') ?? [])
        .flatMap(part => part.getAnimations()).filter(animation => animation.playState === 'running')).length))
      .toBe(0);
    await page.getByRole('button', { name: 'Highlights', exact: true }).click();
    await page.getByLabel('Rationale excerpt').fill('change from baseline');
    await page.getByRole('button', { name: 'Replay explanation', exact: true }).click();
    await expect(page.getByLabel('Rationale excerpt')).toHaveValue('change from baseline');
    await page.getByRole('button', { name: 'Save highlight' }).click();
    await expect(page.locator('mark')).toHaveText('change from baseline');
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(page.getByRole('heading', { name: 'What changed?' })).toBeFocused();
    await page.getByRole('radio', { name: 'A new symptom' }).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(totals.locator('dd .sr-only')).toHaveText(['320']);
    await expect.poll(() => totals.evaluate(element =>
      Array.from(element.querySelectorAll('number-flow-react')).flatMap(number =>
        Array.from(number.shadowRoot?.querySelectorAll('*') ?? []).flatMap(part => part.getAnimations())
          .filter(animation => animation.playState === 'running')).length)).toBeGreaterThan(0);
    await totals.evaluate(element => {
      for (const number of element.querySelectorAll('number-flow-react')) {
        for (const part of number.shadowRoot?.querySelectorAll('*') ?? []) {
          for (const animation of part.getAnimations()) {
            if (animation.playState === 'running') animation.updatePlaybackRate(.01);
          }
        }
      }
    });
    await motion.getByRole('button', { name: 'Motion: full', exact: true }).click();
    await motion.getByRole('radio', { name: 'Reduced motion', exact: true }).check();
    await motion.getByRole('button', { name: 'Motion: reduced', exact: true }).click();
    await expect.poll(() => totals.evaluate(element =>
      Array.from(element.querySelectorAll('number-flow-react')).flatMap(number =>
        Array.from(number.shadowRoot?.querySelectorAll('*') ?? []).flatMap(part => part.getAnimations())
          .filter(animation => animation.playState === 'running')).length)).toBe(0);
    await page.getByRole('button', { name: 'See results' }).click();
    await expect(page.getByRole('heading', { name: 'Ward cleared' })).toBeFocused();
    await expect(page.getByText('Personal best · 320 points')).toBeVisible();
    await expect(totals.locator('dd .sr-only')).toHaveText(['320']);
    await expect(totals.locator('number-flow-react')).toHaveCount(1);
    const review = page.getByRole('region', { name: 'Answer review' });
    await expect(review).toContainText('2 of 2 questions available');
    await expect(review.locator('summary')).toHaveCount(2);
    await review.locator('summary').first().click();
    await expect(review.getByText('Correct answer', { exact: true })).toBeVisible();
    await expect(review.getByRole('link', { name: 'Lecture notes · Notes', exact: true })).toBeVisible();
    await expect(review.locator('mark')).toHaveText('change from baseline');
    const reviewAccessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(reviewAccessibility.violations).toEqual([]);
    await expect(page.getByRole('row', { name: /This attempt 100% 320/ })).toBeVisible();
    await page.getByRole('button', { name: 'Older attempts' }).click();
    await expect(page.getByText('Accuracy only')).toBeVisible();
    await page.getByRole('link', { name: 'Return to ward map' }).click();
    await expect(page.getByText('100% best quiz accuracy', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start ward' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry ward' })).toBeVisible();
  });

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`shows heartbeat loading with ${motion} motion preference`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const unlock = Promise.withResolvers<void>();
    await page.route(new RegExp(`/api/quiz-attempts/${attemptId}\\?quizId=${quizId}$`),
      async route => {
        await unlock.promise;
        await route.fulfill({ status: 404, json: { error: 'Saved attempt not found.' } });
      },
    );
    await page.goto(`/play/${quizId}?attempt=${attemptId}`);
    await expect(page).toHaveURL(new RegExp(`/solo\\?quizId=${quizId}&attempt=${attemptId}$`));
    const status = page.getByRole('status').filter({ hasText: 'Loading your ward' });
    try {
      await expect(status).toBeVisible();
      await expect(status.locator('.ward-heartbeat')).toHaveCSS('animation-name',
        motion === 'reduce' ? 'none' : 'ward-heartbeat',
      );
    } finally {
      unlock.resolve();
    }
    await expect(page.getByRole('alert').filter({ hasText: 'Saved attempt not found.' }))
      .toBeVisible();
  });
}


for (const mode of ['self-review', 'legacy'] as const) {
  test(`does not invent points for ${mode} play or results`, async ({ page }) => {
    let isComplete = false;
    const isReview = mode === 'self-review';
    await page.route(`**/api/quiz-attempts/${attemptId}**`, route => {
      const attempt: IAttemptView = {
        id: attemptId, quizId, wardIndex: 0, isPreviousLayout: false,
        title: 'Saved practice', cursor: 0, questionCount: 1,
        scoredQuestionCount: isReview ? 0 : 1,
        questionStartedAt: null, questionElapsedMs: null,
        completedAt: isComplete ? new Date().toISOString() : null,
        score: isComplete && !isReview ? 100 : null,
        accuracyPoints: 0, speedPoints: 0, totalPoints: isReview ? 0 : null,
        usesSpeedPoints: false, feedback: null,
        question: isReview ? {
          id: 'reflection', topic: 'Assessment', format: 'short_response',
          prompt: 'Explain the change.', choices: [],
        } : {
          id: 'legacy-choice', topic: 'Assessment', format: 'multiple_choice',
          prompt: 'Which finding changed?', choices: [
            { id: 'first', text: 'A new finding' }, { id: 'second', text: 'The usual routine' },
          ],
        },
      };
      return route.fulfill({ json: attempt });
    });
    await page.route(`**/api/quizzes/${quizId}/wards?**`, route => route.fulfill({ json: {
      bestPoints: null, hasOlderAttempts: false, recentAttempts: [],
    } }));
    await page.goto(`/solo?quizId=${quizId}&attempt=${attemptId}`);
    await expect(page.getByRole('heading', { name: isReview ? 'Explain the change.'
      : 'Which finding changed?', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Current score' })).toHaveCount(0);
    isComplete = true;
    await page.reload();
    await expect(page.getByRole('heading', { name: isReview ? 'Review complete' : 'Ward cleared',
      exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Current score' })).toHaveCount(0);
    if (isReview) await expect(page.getByText('100% accuracy', { exact: false })).toHaveCount(0);
  });
}
