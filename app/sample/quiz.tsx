'use client';

import { useQuizFocus } from '@/app/components/quiz-focus';

import { Trophy } from 'lucide-react';
import { useRef, useState } from 'react';
import { WardQuestion } from '@/app/components/ward-question';
import { GameAudioProvider, useGameRun } from '@/app/components/game-audio';
import { AnswerReview } from '@/app/components/answer-review';
import { completedAnswerReview } from '@/lib/answer-review';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { gradeWardAnswer } from '@/lib/solo-scoring';
import {
  explainWardAnswer,
  presentWardQuestion,
  type IAttemptView,
} from '@/lib/ward-contract';
import { completedCaseReview, disclosedAnswers, disclosedCorrectStreak } from '@/lib/quiz-case-feedback';
import { sampleQuestions } from './questions';

type TFeedback = NonNullable<IAttemptView['feedback']>;

function SampleRound() {
  const [cursor, setCursor] = useState(0);
  const [answers, setAnswers] = useState<TFeedback[]>([]);
  const [replay, setReplay] = useState(0);
  const results = useRef<HTMLHeadingElement>(null);
  const question = sampleQuestions[cursor];
  useQuizFocus(Boolean(question));
  useGameRun(Boolean(question));
  const savedAnswers = answers.map(({ questionId, choiceIds, response, score }) => ({
    questionId, choiceIds, response, score,
  }));
  const accuracyPoints = disclosedAnswers(sampleQuestions, savedAnswers).reduce(
    (sum, answer) => sum + answer.score,
    0,
  );
  const count = sampleQuestions.length;

  if (!question) {
    return (
      <Card className="mt-5 border-primary/25 bg-ward-mint">
        <CardContent>
          <Trophy aria-hidden="true" className="mb-3 size-8 text-primary" />
          <h2 ref={results} tabIndex={-1}>
            Ward results
          </h2>
          <p>{Math.round((accuracyPoints / count) * 100) / 100}% accuracy</p>
          <AnswerReview items={completedAnswerReview(sampleQuestions, savedAnswers, 2)}
            questionCount={count} referenceMode="sample" />
          <Button
            className="min-h-11"
            onClick={() => {
              setAnswers([]);
              setCursor(0);
              setReplay((current) => current + 1);
            }}
          >
            Replay round
          </Button>
        </CardContent>
      </Card>
    );
  }

  const submitted = answers[cursor];
  const caseReview = completedCaseReview(sampleQuestions, savedAnswers, question, 2);
  const isCasePending = question.caseStudy?.feedbackVersion === 1 && !caseReview;
  const feedback = isCasePending ? null : (submitted ?? null);
  const updates =
    question.caseStudy &&
    sampleQuestions
      .slice(0, cursor + 1)
      .flatMap((item) =>
        item.caseStudy?.id === question.caseStudy?.id && item.caseStudy?.update
          ? [item.caseStudy.update]
          : [],
      );
  const attempt: IAttemptView = {
    id: 'sample',
    quizId: 'sample',
    wardIndex: 0,
    isPreviousLayout: false,
    title: 'First shift',
    cursor,
    questionCount: count,
    scoredQuestionCount: count,
    questionStartedAt: null,
    questionElapsedMs: null,
    completedAt: null,
    score: null,
    accuracyPoints,
    speedPoints: 0,
    totalPoints: null,
    usesSpeedPoints: false,
    correctStreak: disclosedCorrectStreak(sampleQuestions, savedAnswers),
    feedback,
    caseReview,
    submittedAnswer:
      isCasePending && submitted
        ? {
            choiceIds: submitted.choiceIds,
            response: submitted.response,
            elapsedMs: null,
          }
        : undefined,
    question: presentWardQuestion(question, updates, (choices) => {
      if (!choices.length) return choices;
      const offset = replay % choices.length;
      return [...choices.slice(offset), ...choices.slice(0, offset)];
    }),
  };

  return (
    <WardQuestion
      key={question.id}
      attempt={attempt}
      isSaving={false}
      isSample
      focusPrompt={cursor > 0 || replay > 0}
      onAnswer={(choiceIds, response) => {
        const grade = gradeWardAnswer(question, choiceIds, null, 2);
        if (!grade || submitted) return;
        const { id, correctChoiceIds, rationale, tip, citations, rubric } = question;
        setAnswers((current) => [
          ...current,
          {
            questionId: id,
            choiceIds,
            response,
            score: grade.accuracyPoints,
            correctChoiceIds,
            rationale,
            tip,
            citations,
            rubric,
            breakdown: explainWardAnswer(question, { choiceIds, score: grade.accuracyPoints }, 2),
          },
        ]);
      }}
      onNext={() => {
        setCursor((current) => current + 1);
        if (cursor + 1 === count) requestAnimationFrame(() => results.current?.focus());
      }}
    />
  );
}

/** Keep sample playback and its audio scoped to this page. */
export default function SampleQuiz() {
  return (
    <GameAudioProvider>
      <SampleRound />
    </GameAudioProvider>
  );
}
