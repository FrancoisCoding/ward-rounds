import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { medicationQuestion } from '../../support/medication-fixture';
import { ownerQuizSchema, type TOwnerQuiz } from '../../../lib/quiz-detail';
import { applyQuestionEdit, saveQuizQuestionSchema } from '../../../lib/quiz-question-edit';
import {
  explainWardAnswer,
  presentWardQuestion,
  type IAttemptView,
  type TCompletedReviewItem,
} from '../../../lib/ward-contract';

const quizId = '20000000-0000-4000-8000-000000000071';
const attemptId = '20000000-0000-4000-8000-000000000072';

test('medication choice groups stay clear through keyboard selection, partial credit, reload and full review', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('ward-rounds-motion-v1', 'off'));
  const question = medicationQuestion();
  let hasStarted = false;
  const reviews: TCompletedReviewItem[] = [];
  const attempt: IAttemptView = {
    id: attemptId,
    quizId,
    wardIndex: 0,
    title: 'Medication practice',
    isPreviousLayout: false,
    cursor: 0,
    questionCount: 2,
    scoredQuestionCount: 2,
    questionStartedAt: null,
    questionElapsedMs: null,
    completedAt: null,
    score: null,
    accuracyPoints: 0,
    speedPoints: 0,
    totalPoints: null,
    usesSpeedPoints: false,
    question: presentWardQuestion(question, undefined, (choices) => [...choices].reverse()),
    feedback: null,
  };
  await page.route('**/api/quizzes/' + quizId + '/wards**', async (route) => {
    if (route.request().method() === 'POST') {
      hasStarted = true;
      return route.fulfill({ status: 201, json: { id: attemptId } });
    }
    if (route.request().url().includes('board=')) {
      return route.fulfill({
        json: { bestPoints: null, hasOlderAttempts: false, recentAttempts: [] },
      });
    }
    return route.fulfill({
      json: {
        title: 'Medication practice',
        difficulty: 'easy',
        previousAttempts: [],
        wards: [
          {
            index: 0,
            title: 'Medication practice',
            questionCount: 2,
            scoredQuestionCount: 2,
            isUnlocked: true,
            hasFinished: Boolean(attempt.completedAt),
            bestScore: attempt.score,
            activeAttemptId: hasStarted && !attempt.completedAt ? attemptId : null,
          },
        ],
      },
    });
  });
  await page.route('**/api/quiz-attempts/' + attemptId + '?quizId=' + quizId, async (route) => {
    if (route.request().method() === 'PATCH') {
      const input = route.request().postDataJSON();
      if (input.action === 'answer') {
        expect([...input.choiceIds].sort()).toEqual(['category-a', 'treatment-b']);
        attempt.feedback = {
          questionId: attempt.question.id,
          choiceIds: input.choiceIds,
          response: '',
          score: 50,
          speedPoints: 0,
          elapsedMs: null,
          correctChoiceIds: question.correctChoiceIds,
          rationale: question.rationale,
          tip: question.tip,
          rubric: [],
          citations: [],
          breakdown: explainWardAnswer(question, { choiceIds: input.choiceIds, score: 50 }, 2),
        };
        reviews.push({
          position: attempt.cursor + 1,
          question: attempt.question,
          feedback: attempt.feedback,
        });
        attempt.accuracyPoints += 50;
      } else if (attempt.cursor === 0) {
        attempt.cursor = 1;
        attempt.question = { ...attempt.question, id: 'medication-2' };
        attempt.feedback = null;
      } else {
        attempt.completedAt = new Date().toISOString();
        attempt.score = 50;
        attempt.completedReview = reviews;
      }
    }
    return route.fulfill({ json: attempt });
  });
  await page.goto('/solo?quizId=' + quizId);
  await page.getByRole('button', { name: 'Start ward', exact: true }).click();
  const category = page.getByRole('group', { name: 'Medication category', exact: true });
  const treatment = page.getByRole('group', { name: 'What it treats', exact: true });
  await expect(page.getByText('Medication: Course medication A', { exact: true })).toBeVisible();
  await expect(category).toBeVisible();
  await expect(treatment).toBeVisible();
  const submit = page.getByRole('button', { name: 'Check answer', exact: true });
  await expect(submit).toBeDisabled();
  await category.getByRole('radio', { name: 'Category beta', exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(category.getByRole('radio', { name: 'Category alpha', exact: true })).toBeChecked();
  await expect(submit).toBeDisabled();
  await treatment.getByRole('radio', { name: 'Condition beta', exact: true }).check();
  await expect(submit).toBeEnabled();
  await expect(
    treatment.getByRole('radio', { name: 'Condition alpha', exact: true }),
  ).not.toBeChecked();
  await page.screenshot({
    path: testInfo.outputPath('medication-paired-choices.png'),
    fullPage: true,
  });
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Partial credit', exact: true })).toBeFocused();
  await expect(page.getByText('50% credit', { exact: true })).toBeVisible();
  await expect(page.getByText('Medication category', { exact: true })).toBeVisible();
  await expect(page.getByText('What it treats', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('50% credit', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check answer', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  await category.getByRole('radio', { name: 'Category alpha', exact: true }).check();
  await treatment.getByRole('radio', { name: 'Condition beta', exact: true }).check();
  await submit.click();
  await page.getByRole('button', { name: 'See results', exact: true }).click();
  const review = page.getByRole('region', { name: 'Answer review' });
  await expect(review).toContainText('2 of 2 questions available');
  await review.locator('summary').first().click();
  await expect(review.getByText('Medication category', { exact: true })).toBeVisible();
  await expect(review.getByText('What it treats', { exact: true })).toBeVisible();
  await expect(review).toContainText('Condition alpha');
  expect(errors).toEqual([]);
});

test('owners edit medication wording and exactly one correct option in each group', async ({
  page,
}) => {
  expect(
    (
      await page.request.post('/api/session', {
        data: {
          email: 'medication-editor-' + randomUUID() + '@example.test',
          password: 'student-test-password',
        },
      })
    ).ok(),
  ).toBe(true);
  const set = await page.request.post('/api/study-sets', { data: { title: 'Medication editor' } });
  const { id: setId } = await set.json();
  expect(
    (
      await page.request.post('/api/study-sets/' + setId, {
        multipart: { title: 'Lecture', text: 'Compare findings with baseline.' },
      })
    ).ok(),
  ).toBe(true);
  await page.goto('/study?view=quizzes&setId=' + setId);
  await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
  await page.getByRole('link', { name: 'Open quiz', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Clinical cues practice', exact: true }),
  ).toBeVisible();
  const id = new URL(page.url()).pathname.split('/').at(-1);
  const endpoint = '/api/study-sets/' + setId + '/quizzes/' + id;
  const original = ownerQuizSchema.parse(await (await page.request.get(endpoint)).json());
  const medication = medicationQuestion();
  let saved: TOwnerQuiz = {
    ...original,
    quiz: {
      ...original.quiz,
      formatVersion: 2 as const,
      questions: [medication, { ...medication, id: 'medication-2' }],
    },
  };
  await page.route('**' + endpoint, (route) => route.fulfill({ json: saved }));
  await page.route('**' + endpoint + '/questions/' + medication.id, async (route) => {
    const input = saveQuizQuestionSchema.parse(route.request().postDataJSON());
    const result = applyQuestionEdit(saved.quiz.questions[0], input.question);
    if (!result) return route.fulfill({ status: 400, json: { error: 'Invalid answer key.' } });
    saved = {
      ...saved,
      revision: saved.revision + 1,
      quiz: { ...saved.quiz, questions: [result, saved.quiz.questions[1]] },
    };
    return route.fulfill({ json: { revision: saved.revision, question: result } });
  });
  await page.reload();
  await page.getByText(medication.prompt, { exact: true }).first().click();
  await page.getByRole('button', { name: 'Edit question', exact: true }).click();
  const editor = page.getByRole('form', { name: 'Edit question', exact: true });
  await editor
    .getByRole('textbox', { name: 'Medication name', exact: true })
    .fill('Reviewed course medication');
  const category = editor.getByRole('group', { name: 'Medication category', exact: true });
  await category.getByRole('radio', { name: 'Correct option 2', exact: true }).check();
  await category.getByRole('textbox', { name: 'Option 2', exact: true }).fill('Reviewed category');
  await editor.getByRole('button', { name: 'Save question', exact: true }).click();
  await expect(editor).toHaveCount(0);
  expect(saved.quiz.questions[0].correctChoiceIds).toEqual(['category-b', 'treatment-a']);
  await expect(
    page.getByText('Reviewed course medication', { exact: false }).first(),
  ).toBeVisible();
  await expect(page.getByText('Reviewed category', { exact: false }).first()).toBeVisible();
});
