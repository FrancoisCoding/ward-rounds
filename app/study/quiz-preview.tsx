'use client';

import type { ReactNode } from 'react';
import { RationaleHighlights } from '@/app/components/rationale-highlights';
import QuizCitations from '@/app/components/quiz-citations';
import type { IGeneratedQuiz, IQuizQuestion } from '@/lib/quiz-contract';
import { QuizPreviewView } from './quiz-preview-view';

/** Connect saved quiz presentation to private highlights, citations, and question editing. */
export function QuizPreview({
  quiz,
  quizId,
  sourceTitles,
  renderQuestionAction,
}: {
  quiz: IGeneratedQuiz;
  quizId: string;
  sourceTitles: ReadonlyMap<string, string>;
  renderQuestionAction: (question: IQuizQuestion) => ReactNode;
}) {
  return (
    <QuizPreviewView
      quiz={quiz}
      renderQuestionAction={renderQuestionAction}
      renderRationale={(question) => (
        <RationaleHighlights text={question.rationale} questionId={question.id} quizId={quizId} />
      )}
      renderCitations={(citations) => (
        <QuizCitations sourceTitles={sourceTitles} citations={citations} />
      )}
    />
  );
}
