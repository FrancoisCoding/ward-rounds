import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { IAttemptView, TCompletedReviewItem } from '../../../lib/ward-contract';

const quizId = '20000000-0000-4000-8000-000000000001';
const attemptId = '20000000-0000-4000-8000-000000000002';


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
