import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { completedAnswerReview } from '../../../lib/answer-review';
import { sampleQuestions } from '../../../app/sample/questions';
import { publicPlayQuiz } from '../../../lib/public-play-quiz';
import { gradeWardAnswer } from '../../../lib/solo-scoring';
import { attemptActionSchema, explainWardAnswer, presentWardQuestion, type IAttemptView, type ISavedAnswer } from '../../../lib/ward-contract';

test('plays a published quiz, restores feedback, and replays', async ({ page, request }) => {
  const id = randomUUID();
  const provider = 'http://127.0.0.1:3139/test/publication';
  await request.put(provider, { data: { quizId: id, publication: {
    status: { id: 1, privateRevision: 0, displayName: 'Nursing club' },
    listing: { title: 'Shared assessment practice', description: '', topic: '', tags: [],
      questionCount: 2, difficulty: 'easy', displayName: 'Nursing club' },
  } } });
  const quiz = publicPlayQuiz({ title: 'Shared assessment practice', model: 'test',
    questions: sampleQuestions.slice(0, 2), objectives: [], sourceIssues: [], supplemental: [],
    formatVersion: 2 });
  let attempt: IAttemptView | null = null;
  let savedAnswers: ISavedAnswer[] = [];
  await page.route('**/api/public-quizzes/' + id + '/play', async route => {
    const method = route.request().method();
    if (method === 'POST') {
      savedAnswers = [];
      attempt = {
        id: randomUUID(), quizId: id, wardIndex: 0, isPreviousLayout: false, title: quiz.title,
        cursor: 0, questionCount: 2, scoredQuestionCount: 2, questionStartedAt: null,
        questionElapsedMs: null, completedAt: null, score: null, accuracyPoints: 0,
        speedPoints: 0, totalPoints: 0, usesSpeedPoints: false,
        question: presentWardQuestion(quiz.questions[0], undefined, choices => choices),
        feedback: null,
      };
    } else if (method === 'PATCH' && attempt) {
      const input = attemptActionSchema.parse(route.request().postDataJSON());
      const question = quiz.questions[attempt.cursor];
      if (input.action === 'answer') {
        const grade = gradeWardAnswer(question, input.choiceIds, null, 2);
        expect(grade).toBeTruthy();
        savedAnswers.push({ questionId: question.id, choiceIds: input.choiceIds,
          response: '', score: grade?.accuracyPoints ?? 0 });
        attempt = { ...attempt, accuracyPoints: attempt.accuracyPoints + (grade?.accuracyPoints ?? 0),
          totalPoints: (attempt.totalPoints ?? 0) + (grade?.accuracyPoints ?? 0),
          feedback: { questionId: question.id, choiceIds: input.choiceIds, response: '',
            score: grade?.accuracyPoints ?? 0, correctChoiceIds: question.correctChoiceIds,
            rationale: question.rationale, tip: question.tip, citations: [], rubric: [],
            breakdown: explainWardAnswer(question, { choiceIds: input.choiceIds,
              score: grade?.accuracyPoints ?? 0 }, 2) },
        };
      } else if (attempt.cursor === 1) {
        attempt = { ...attempt, completedAt: new Date().toISOString(), score: 100,
          completedReview: completedAnswerReview(quiz.questions, savedAnswers, 2) };
      } else {
        attempt = { ...attempt, cursor: 1, feedback: null,
          question: presentWardQuestion(quiz.questions[1], undefined, choices => choices) };
      }
    }
    await route.fulfill({ json: { attempt } });
  });
  try {
    await page.goto('/quizzes/' + id);
    await page.getByRole('button', { name: 'Start quiz' }).click();
    await expect(page.getByRole('navigation', { name: 'Quiz navigation' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Exit quiz', exact: true })).toHaveAttribute('href', '/discover');
    await expect(page.getByText('By Nursing club', { exact: true })).toBeHidden();
    await expect(page.getByRole('heading', { name: quiz.title, exact: true })).toBeVisible();
    const points = page.getByRole('region', { name: 'Current score', exact: true });
    await expect(points.locator('dd .sr-only')).toHaveText(['0']);
    await expect(points.getByText('Points', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: /Assess breathing/ }).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeFocused();
    await expect(points.locator('dd .sr-only')).toHaveText(['100']);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next question' }).click();
    await page.getByRole('checkbox', { name: 'New confusion', exact: true }).check();
    await page.getByRole('checkbox', { name: 'Sudden difficulty breathing', exact: true }).check();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.getByRole('button', { name: 'See results' }).click();
    await expect(page.getByRole('heading', { name: 'Quiz results' })).toBeFocused();
    await expect(page.getByText('100% accuracy', { exact: true })).toBeVisible();
    await expect(points.locator('dd .sr-only')).toHaveText(['200']);
    await expect(points.locator('number-flow-react')).toHaveCount(1);
    await expect(page.getByText('200 accuracy points · 0 speed points')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    await expect(page.getByText('By Nursing club', { exact: true })).toBeVisible();
    const review = page.getByRole('region', { name: 'Answer review' });
    await expect(review).toContainText('2 of 2 questions available');
    await expect(review.locator('summary')).toHaveCount(2);
    await review.locator('summary').first().click();
    await expect(review.getByText('Your answer', { exact: true })).toBeVisible();
    await expect(review.getByRole('heading', { name: 'Rationale', exact: true })).toBeVisible();
    await expect(review.getByText('Study tip:', { exact: true })).toBeVisible();
    await expect(review.getByRole('link')).toHaveCount(0);
    await page.reload();
    await expect(review).toContainText('2 of 2 questions available');
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();
    await expect(points.locator('dd .sr-only')).toHaveText(['0']);
  } finally {
    await request.put(provider, { data: { quizId: id, publication: null } });
  }
});
