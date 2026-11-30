import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { IAttemptView } from '../lib/ward-contract';

const quizId = '20000000-0000-4000-8000-000000000001';
const attemptId = '20000000-0000-4000-8000-000000000002';

test('starts a timed ward, resumes feedback after reload, and returns to the unlocked map',
  async ({ page }) => {
    let hasStarted = false;
    const attempt: IAttemptView = {
      id: attemptId, quizId, wardIndex: 0, title: 'Assessment', cursor: 0, questionCount: 1,
      timed: false, startedAt: new Date().toISOString(), completedAt: null, score: null,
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
        attempt.timed = input.timed;
        hasStarted = true;
        await route.fulfill({ status: 201, json: { id: attemptId } });
        return;
      }
      await route.fulfill({ json: { title: 'Clinical cues practice', difficulty: 'easy', wards: [
        { index: 0, title: 'Assessment', questionCount: 1, isUnlocked: true,
          bestScore: attempt.score, activeAttemptId: hasStarted && !attempt.completedAt
            ? attemptId : null },
        { index: 1, title: 'Teaching', questionCount: 1, isUnlocked: Boolean(attempt.completedAt),
          bestScore: null, activeAttemptId: null },
      ] } });
    });
    await page.route(`**/api/quiz-attempts/${attemptId}`, async route => {
      if (route.request().method() === 'PATCH') {
        const input = route.request().postDataJSON();
        expect(input.questionId).toBe('question-1');
        if (input.action === 'answer') {
          expect(input.choiceIds).toEqual(['choice-1']);
          attempt.feedback = {
            questionId: 'question-1', choiceIds: input.choiceIds, response: '', score: 100,
            rubric: [], correctChoiceIds: ['choice-1'],
            rationale: 'Assess the change from baseline.', tip: 'Find what changed.',
            citations: [{ sourceId: quizId, sourceTitle: 'Lecture notes', position: 1,
              label: 'Notes', evidence: 'Assess the change from baseline.' }],
          };
        } else {
          attempt.score = 100;
          attempt.completedAt = new Date().toISOString();
        }
      }
      await route.fulfill({ json: attempt });
    });

    await page.goto(`/play/${quizId}`);
    await expect(page.getByText('Locked')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Show an elapsed timer for new wards' }).check();
    await page.getByRole('button', { name: 'Start ward' }).click();
    await expect(page.getByRole('heading', { name: 'Which cue is new?' })).toBeFocused();
    await expect(page.getByRole('timer', { name: 'Elapsed time' })).toBeVisible();
    await page.getByRole('radio', { name: 'A new symptom' }).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.getByRole('heading', { name: 'Correct · 100%' })).toBeFocused();
    await page.reload();
    await expect(page.getByText('Lecture notes · Notes')).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByRole('button', { name: 'See results' }).click();
    await expect(page.getByRole('heading', { name: 'Ward cleared' })).toBeFocused();
    await page.getByRole('link', { name: 'Return to ward map' }).click();
    await expect(page.getByRole('button', { name: 'Start ward' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry ward' })).toBeVisible();
  });
