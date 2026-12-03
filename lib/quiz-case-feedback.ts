import type { IQuizQuestion } from './quiz-contract';
import { explainWardAnswer, presentWardQuestion, type ISavedAnswer } from './ward-contract';

/** Project only marks from completed cases, keeping every legacy answer visible as before. */
export function disclosedAnswers(questions: IQuizQuestion[], answers: ISavedAnswer[]) {
  const submitted = new Set(answers.map((answer) => answer.questionId));
  return answers.filter((answer) => {
    const question = questions.find((item) => item.id === answer.questionId);
    return (
      !question?.caseStudy?.feedbackVersion ||
      questions
        .filter((item) => item.caseStudy?.id === question.caseStudy?.id)
        .every((item) => submitted.has(item.id))
    );
  });
}

/** Build the case-end review from the pinned questions only once all three stages are saved. */
export function completedCaseReview(
  questions: IQuizQuestion[],
  answers: ISavedAnswer[],
  question: IQuizQuestion,
  formatVersion?: 2,
) {
  if (question.caseStudy?.feedbackVersion !== 1) return undefined;
  const items = questions.filter((item) => item.caseStudy?.id === question.caseStudy?.id);
  if (!items.every((item) => answers.some((answer) => answer.questionId === item.id)))
    return undefined;
  return items.flatMap((item) => {
    const answer = answers.find((saved) => saved.questionId === item.id);
    if (!answer) return [];
    return [
      {
        question: presentWardQuestion(item, undefined, (choices) => choices),
        feedback: {
          ...answer,
          correctChoiceIds: item.correctChoiceIds,
          rationale: item.rationale,
          tip: item.tip,
          citations: item.citations,
          rubric: item.rubric,
          breakdown: explainWardAnswer(item, answer, formatVersion),
        },
      },
    ];
  });
}

/** Count consecutive fully correct scored answers from disclosed outcomes only. */
export function disclosedCorrectStreak(questions: IQuizQuestion[], answers: ISavedAnswer[]) {
  return disclosedAnswers(questions, answers).reduce((streak, answer) => {
    const question = questions.find(item => item.id === answer.questionId);
    if (!question || question.format === 'short_response' || answer.isReview) return streak;
    return answer.score === 100 ? streak + 1 : 0;
  }, 0);
}
