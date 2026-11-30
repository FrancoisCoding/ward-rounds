import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { IAttemptView } from '../lib/ward-contract';

const quizId = '20000000-0000-4000-8000-000000000001';
const attemptId = '20000000-0000-4000-8000-000000000002';

test('counts up, resumes the score after reload, and shows recent attempts',
  async ({ page }) => {
    let hasStarted = false;
    const attempt: IAttemptView = {
      id: attemptId, quizId, wardIndex: 0, title: 'Assessment', cursor: 0, questionCount: 1,
      questionStartedAt: null, questionElapsedMs: null, completedAt: null, score: null,
      scoredQuestionCount: 1,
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
      await route.fulfill({ json: { title: 'Clinical cues practice', difficulty: 'easy', wards: [
        { index: 0, title: 'Assessment', questionCount: 1, scoredQuestionCount: 1,
          isUnlocked: true, hasFinished: Boolean(attempt.completedAt),
          bestScore: attempt.score, activeAttemptId: hasStarted && !attempt.completedAt
            ? attemptId : null },
        { index: 1, title: 'Teaching', questionCount: 1, scoredQuestionCount: 1,
          isUnlocked: Boolean(attempt.completedAt), hasFinished: false,
          bestScore: null, activeAttemptId: null },
      ] } });
    });
    await page.route(new RegExp(`/api/quizzes/${quizId}/wards\\?board=0&page=0$`), route =>
      route.fulfill({ json: { bestPoints: 160, hasOlderAttempts: true, recentAttempts: [
        { id: attemptId, accuracy: 100, points: 160, completedAt: new Date().toISOString() },
      ] } }),
    );
    await page.route(new RegExp(`/api/quizzes/${quizId}/wards\\?board=0&page=1$`), route =>
      route.fulfill({ json: { bestPoints: 160, hasOlderAttempts: false, recentAttempts: [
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
        expect(input.questionId).toBe('question-1');
        if (input.action === 'answer') {
          expect(input.choiceIds).toEqual(['choice-1']);
          attempt.feedback = {
            questionId: 'question-1', choiceIds: input.choiceIds, response: '', score: 100,
            elapsedMs: 12000, speedPoints: 60,
            rubric: [], correctChoiceIds: ['choice-1'],
            rationale: 'Assess the change from baseline.', tip: 'Find what changed.',
            citations: [{ sourceId: quizId, sourceTitle: 'Lecture notes', position: 1,
              label: 'Notes', evidence: 'Assess the change from baseline.' }],
          };
          attempt.accuracyPoints = 100;
          attempt.speedPoints = 60;
          attempt.totalPoints = 160;
        } else {
          attempt.score = 100;
          attempt.completedAt = new Date().toISOString();
        }
      }
      await route.fulfill({ json: attempt });
    });

    await page.clock.setFixedTime(new Date('2033-01-01T12:00:00Z'));
    await page.goto(`/play/${quizId}?gameMode=normal`);
    await expect(page).toHaveURL(new RegExp(`/solo\\?quizId=${quizId}$`));
    await expect(page.getByText('Locked')).toBeVisible();
    await page.getByRole('button', { name: 'Start ward' }).click();
    await expect(page.getByRole('heading', { name: 'Which cue is new?' })).toBeFocused();
    const timer = page.getByRole('timer', { name: 'Elapsed time' });
    await expect(timer).toBeVisible();
    await expect(timer).not.toHaveText('0:00', { timeout: 3000 });
    await page.reload();
    await expect(timer).toBeVisible();
    await expect(timer).not.toHaveText('0:00');
    await page.getByRole('radio', { name: 'A new symptom' }).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
    await expect(timer).toHaveText('0:12');
    await expect(page.getByText('+100 accuracy points · +60 speed points')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Lecture notes · Notes')).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByRole('button', { name: 'See results' }).click();
    await expect(page.getByRole('heading', { name: 'Ward cleared' })).toBeFocused();
    await expect(page.getByText('Personal best · 160 points')).toBeVisible();
    await expect(page.getByRole('row', { name: /This attempt 100% 160/ })).toBeVisible();
    await page.getByRole('button', { name: 'Older attempts' }).click();
    await expect(page.getByText('Accuracy only')).toBeVisible();
    await page.getByRole('link', { name: 'Return to ward map' }).click();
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
