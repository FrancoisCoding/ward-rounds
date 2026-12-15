import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sampleQuestions } from '../../../app/sample/questions';
import type { IQuizQuestion } from '../../../lib/quiz-contract';
import { completedCaseReview, disclosedAnswers } from '../../../lib/quiz-case-feedback';
import { gradeWardAnswer } from '../../../lib/solo-scoring';
import {
  attemptActionSchema,
  presentWardQuestion,
  type IAttemptView,
  type ISavedAnswer,
} from '../../../lib/ward-contract';

test('a quiz case saves each response without revealing marks until its final stage', async ({
  page,
}) => {
  const quizId = '40000000-0000-4000-8000-000000000001';
  const id = '40000000-0000-4000-8000-000000000002';
  const questions: IQuizQuestion[] = [1, 2, 3].map((position) => ({
    ...sampleQuestions[0],
    id: 'stage-' + position,
    prompt: [
      'Which action comes first?',
      'Which diagnosis fits?',
      'Which continued care is appropriate?',
    ][position - 1],
    caseStudy: {
      id: 'case',
      position,
      feedbackVersion: 1,
      diagnosisKind: 'medical_condition',
      title: 'Fictional patient',
      assessment: 'A new breathing concern.',
      notes: 'Compare the cues.',
      ...(position > 1 ? { update: 'Chart update for stage ' + position } : {}),
    },
  }));
  let cursor = 0;
  const answers: ISavedAnswer[] = [];
  await page.route('**/api/quiz-attempts/' + id + '**', async (route) => {
    const question = questions[cursor];
    if (route.request().method() === 'PATCH') {
      const action = attemptActionSchema.parse(route.request().postDataJSON());
      if (action.action === 'answer') {
        const grade = gradeWardAnswer(question, action.choiceIds, null, 2);
        if (!grade) throw new Error('Invalid fixture answer.');
        answers.push({
          questionId: question.id,
          choiceIds: action.choiceIds,
          response: '',
          score: grade.accuracyPoints,
          speedPoints: 0,
        });
      } else if (action.action === 'advance') cursor++;
    }
    const current = questions[cursor];
    const answer = answers[cursor];
    const visible = disclosedAnswers(questions, answers);
    const review = completedCaseReview(questions, answers, current, 2);
    const view: IAttemptView = {
      id,
      quizId,
      wardIndex: 0,
      isPreviousLayout: false,
      title: 'Patient case practice',
      cursor,
      questionCount: 3,
      scoredQuestionCount: 3,
      questionStartedAt: null,
      questionElapsedMs: null,
      completedAt: null,
      score: null,
      accuracyPoints: visible.reduce((sum, item) => sum + item.score, 0),
      speedPoints: 0,
      totalPoints: visible.reduce((sum, item) => sum + item.score, 0),
      usesSpeedPoints: true,
      question: presentWardQuestion(
        current,
        questions.slice(0, cursor + 1).flatMap((item) => item.caseStudy?.update ?? []),
        (choices) => choices,
      ),
      submittedAnswer:
        answer && !review
          ? { choiceIds: answer.choiceIds, response: '', elapsedMs: null }
          : undefined,
      caseReview: review,
      feedback: review?.[2].feedback ?? null,
    };
    await route.fulfill({ json: view });
  });
  await page.goto('/solo?quizId=' + quizId + '&attempt=' + id);
  await expect(page.getByText('Chart update for stage 2', { exact: false })).toHaveCount(0);
  for (let position = 0; position < 3; position++) {
    await expect(
      page.getByRole('heading', { name: questions[position].prompt, exact: true }),
    ).toBeFocused();
    await page
      .getByRole('radio', { name: position === 0 ? /Document/ : /Assess breathing/ })
      .check();
    await page.getByRole('button', { name: 'Check answer', exact: true }).click();
    if (position < 2) {
      await expect(page.getByRole('region', { name: 'Current score' }).locator('dd .sr-only'))
        .toHaveText(['0']);
      await expect(
        page.getByRole('heading', { name: 'Response saved', exact: true }),
      ).toBeFocused();
      await expect(
        page.getByText(
          'New breathing difficulty calls for a prompt assessment of respiratory status.',
          { exact: true },
        ),
      ).toHaveCount(0);
      await expect(page.getByRole('radio').first()).toBeDisabled();
      await page.getByRole('button', { name: 'Continue case', exact: true }).click();
    }
  }
  await expect(page.getByRole('heading', { name: 'Case review', exact: true })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Current score' }).locator('dd .sr-only'))
    .toHaveText(['200']);
  await expect(page.getByRole('heading', { name: 'Priority action', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Diagnosis', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Continued care', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'See results', exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
