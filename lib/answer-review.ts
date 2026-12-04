import type { IQuizQuestion } from './quiz-contract';
import { disclosedAnswers } from './quiz-case-feedback';
import {
  explainWardAnswer,
  presentWardQuestion,
  type ISavedAnswer,
  type TCompletedReviewItem,
} from './ward-contract';

interface IReviewRange {
  start: number;
  count: number;
}

/** Project all disclosed saved answers from a completed run's pinned question range without regrading. */
export function completedAnswerReview(
  questions: IQuizQuestion[],
  answers: ISavedAnswer[],
  formatVersion?: 2,
  range: IReviewRange = { start: 0, count: questions.length },
): TCompletedReviewItem[] {
  const disclosed = new Map(
    disclosedAnswers(questions, answers).map((answer) => [answer.questionId, answer]),
  );
  return questions.slice(range.start, range.start + range.count).flatMap((question, index) => {
    const answer = disclosed.get(question.id);
    if (!answer) return [];
    const isReview = Boolean(
      answer.isReview || (question.format === 'short_response' && !answer.rubric?.length),
    );
    const updates =
      question.caseStudy &&
      questions
        .slice(0, range.start + index + 1)
        .flatMap((prior) =>
          prior.caseStudy?.id === question.caseStudy?.id && prior.caseStudy?.update
            ? [prior.caseStudy.update]
            : [],
        );
    return [
      {
        position: index + 1,
        question: presentWardQuestion(question, updates, (choices) => choices),
        feedback: {
          ...answer,
          isReview,
          correctChoiceIds: question.correctChoiceIds,
          rationale: question.rationale,
          tip: question.tip,
          citations: question.citations,
          rubric: question.rubric,
          previousGrade:
            question.format === 'short_response' && !isReview ? answer.rubric : undefined,
          breakdown: explainWardAnswer(question, answer, formatVersion),
        },
      },
    ];
  });
}
