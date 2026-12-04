'use client';

import { ContentLoading } from '@/app/components/content-loading';

import { QuizSecondary, useQuizFocus } from '@/app/components/quiz-focus';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { QuizPlayLayout, QuizPoints } from '@/app/components/quiz-points';
import { WardQuestion } from '@/app/components/ward-question';
import { GameAudioProvider, useGameAudio, useGameRun } from '@/app/components/game-audio';
import { AnswerReview } from '@/app/components/answer-review';
import { Button } from '@/app/components/ui/button';
import { json, send } from '@/app/study/requests';
import { QuizLeaderboard } from './quiz-leaderboard';
import { QuizImprovement } from '@/app/components/quiz-completion';
import { attemptViewSchema, type IAttemptView, type TAttemptAction } from '@/lib/ward-contract';

const result = z.object({ attempt: attemptViewSchema.nullable() });

/** Resume the player's published quiz or start a new run with server-graded answers. */
function PublicRound({ quizId, title }: { quizId: string; title: string }) {
  const audio = useGameAudio();
  const [attempt, setAttempt] = useState<IAttemptView | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [isTimed, setTimed] = useState(false);
  const [error, setError] = useState('');
  const summary = useRef<HTMLHeadingElement>(null);
  const endpoint = `/api/public-quizzes/${quizId}/play`;
  const isFocused = useQuizFocus(Boolean(attempt && !attempt.completedAt && error !== 'This quiz is no longer public.'));
  useEffect(() => {
    let active = true;
    send(endpoint, result).then(data => {
      if (active) { setAttempt(data.attempt); setLoading(false); }
    }).catch(failure => {
      if (active) {
        setError(failure instanceof Error ? failure.message : 'Could not resume this quiz.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [endpoint]);
  const isComplete = Boolean(attempt?.completedAt);
  useGameRun(Boolean(attempt && !isComplete && error !== 'This quiz is no longer public.'));
  useEffect(() => { if (isComplete) summary.current?.focus(); }, [isComplete]);

  async function mutate(action?: TAttemptAction) {
    if (isSaving) return;
    if (!action) audio?.begin();
    setSaving(true);
    setError('');
    try {
      const data = await send(endpoint, result,
        action ? json('PATCH', action) : json('POST', { timed: isTimed }));
      setAttempt(data.attempt);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save your answer.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <section className="mt-5" aria-label="Play published quiz">
      {isFocused && <h1 className="wrap-anywhere">{title}</h1>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {error === 'This quiz is no longer public.' ? null : isLoading ? <ContentLoading label="Checking saved progress" layout="list" isCompact /> : (
        <>
          {attempt && !isComplete ? (
            <QuizPlayLayout key={attempt.id} points={attempt.totalPoints}
              scoredQuestionCount={attempt.scoredQuestionCount}>
              <WardQuestion key={attempt.id + attempt.question.id} attempt={attempt} isSaving={isSaving} isSample
                onAnswer={(choiceIds, response) => void mutate({
                  action: 'answer', questionId: attempt.question.id, choiceIds, response,
                })}
                onNext={() => void mutate({ action: 'advance', questionId: attempt.question.id })} />
            </QuizPlayLayout>
          ) : (
            <div className="rounded-lg border border-ward-line bg-card p-4">
              {attempt && (
                <>
                  <h2 ref={summary} tabIndex={-1}>Quiz results</h2>
                  <p>{attempt.score === null ? 'Self-review complete' : `${attempt.score}% accuracy`}</p>
                  <QuizPoints points={attempt.totalPoints} scoredQuestionCount={attempt.scoredQuestionCount} />
                  <QuizImprovement accuracy={attempt.score} points={attempt.totalPoints}
                    comparison={attempt.comparison} />
                  <AnswerReview items={attempt.completedReview} questionCount={attempt.questionCount}
                    legacyItems={attempt.partialCredit} referenceMode="public" />
                </>
              )}
              <label className="mb-3 flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={isTimed} disabled={isSaving}
                  onChange={event => setTimed(event.target.checked)} className="size-5 accent-primary" />
                Timed play with speed points
              </label>
              <Button disabled={isSaving} className="min-h-11" onClick={() => void mutate()}>
                {isSaving ? 'Starting…' : attempt ? 'Play again' : 'Start quiz'}
              </Button>
              <p className="mb-0 mt-2 text-sm text-ward-muted">
                Guest progress is available in this browser for 24 hours.
                Signed-in progress is saved to your account.
              </p>
            </div>
          )}
        </>
      )}
    </section>
    <QuizSecondary><QuizLeaderboard key={attempt?.completedAt ? attempt.id : 'public-board'} quizId={quizId}
      completedRun={attempt?.completedAt && attempt.scoredQuestionCount > 0
        ? { id: attempt.id, timed: attempt.usesSpeedPoints } : undefined} /></QuizSecondary>
    </>
  );
}

/** Isolate public gameplay audio from private study and other quiz pages. */
export function PublicPlay({ quizId, title }: { quizId: string; title: string }) {
  return <GameAudioProvider key={quizId}><PublicRound quizId={quizId} title={title} /></GameAudioProvider>;
}
