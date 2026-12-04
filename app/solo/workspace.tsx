'use client';

import { useQuizFocus } from '@/app/components/quiz-focus';

import { z } from 'zod';

import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient }
  from '@tanstack/react-query';
import { Check, ClipboardList, LockKeyhole, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { WardQuestion } from '@/app/components/ward-question';
import { GameAudioProvider, useGameAudio, useGameRun } from '@/app/components/game-audio';
import { AnswerReview } from '@/app/components/answer-review';
import HeartbeatLoading from '@/app/components/heartbeat-loading';
import { QuizImprovement } from '@/app/components/quiz-completion';
import { idResponse, json, send } from '@/app/study/requests';
import { soloUrl } from '@/lib/solo-url';
import {
  WARD_PASS_SCORE, attemptViewSchema, wardMapSchema, wardScoreboardSchema,
  type IAttemptView, type TAttemptAction,
} from '@/lib/ward-contract';

const practiceResponseSchema = idResponse.extend({ setId: z.string(), queued: z.boolean() });

const panel = 'rounded-2xl border border-ward-line bg-ward-paper p-4 sm:p-6';

function ReplayActions({ quizId }: { quizId: string }) {
  const router = useRouter();
  const pending = useRef<{ mode: 'missed' | 'rematch'; requestId: string } | null>(null);
  const practice = useMutation({
    mutationFn: (input: { mode: 'missed' | 'rematch'; requestId: string }) =>
      send(
        '/api/quizzes/' + quizId + '/practice', practiceResponseSchema, json('POST', input),
      ),
    onSuccess: result => {
      pending.current = null;
      if (!result.queued) router.push(soloUrl(result.id));
    },
  });

  function handlePractice(mode: 'missed' | 'rematch') {
    if (pending.current?.mode !== mode) pending.current = { mode, requestId: crypto.randomUUID() };
    practice.mutate(pending.current);
  }

  return (
    <Card className="my-4 bg-ward-lavender">
      <CardContent>
        <h2 className="mb-1 text-xl">Practice missed concepts</h2>
        <p className="text-sm text-muted-foreground">
          Revisit your misses or practice them in new source-backed cases.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" disabled={practice.isPending}
            onClick={() => handlePractice('missed')}>Practice misses</Button>
          <Button variant="outline" className="min-h-11" disabled={practice.isPending}
            onClick={() => handlePractice('rematch')}>Generate adaptive rematch</Button>
        </div>
        {practice.isPending && <p role="status" className="mt-2">Preparing practice…</p>}
        {practice.error && <p role="alert" className="mt-2">{practice.error.message}</p>}
        {practice.data?.queued && <p role="status" className="mt-2">
          Rematch queued. <Link href={'/study?setId=' + practice.data.setId}
            className="underline">Open quiz history</Link>
        </p>}
      </CardContent>
    </Card>
  );
}

function WardMap({ quizId }: { quizId: string }) {
  const audio = useGameAudio();
  const heading = useRef<HTMLHeadingElement>(null);
  const [timed, setTimed] = useState(true);
  const pendingStart = useRef<{ wardIndex: number; requestId: string; timed: boolean } | null>(null);
  const router = useRouter();
  const endpoint = `/api/quizzes/${quizId}/wards`;
  const map = useQuery({ queryKey: ['wards', quizId], queryFn: () => send(endpoint, wardMapSchema) });
  const start = useMutation({
    mutationFn: (input: { wardIndex: number; requestId: string; timed: boolean }) => send(
      endpoint, idResponse, json('POST', input),
    ),
    onSuccess: ({ id }) => {
      pendingStart.current = null;
      router.push(soloUrl(quizId, id));
    },
  });
  const isReady = map.isSuccess;
  useEffect(() => {
    if (isReady) heading.current?.focus();
  }, [isReady]);

  if (map.isPending) return <HeartbeatLoading />;
  if (map.isError) {
    return <p role="alert">{map.error.message} <Link href="/study">Study library</Link></p>;
  }
  const wards = map.data.wards;
  const cleared = wards.filter(ward => ward.bestScore !== null
    ? ward.bestScore >= WARD_PASS_SCORE : ward.scoredQuestionCount === 0 && ward.hasFinished).length;
  const scored = wards.reduce((total, ward) => ({
    questions: total.questions + (ward.bestScore === null ? 0 : ward.scoredQuestionCount),
    available: total.available + ward.scoredQuestionCount,
    weighted: total.weighted + (ward.bestScore ?? 0) * ward.scoredQuestionCount,
  }), { questions: 0, available: 0, weighted: 0 });

  function handleStart(wardIndex: number) {
    audio?.begin();
    if (pendingStart.current?.wardIndex !== wardIndex || pendingStart.current.timed !== timed) {
      pendingStart.current = { wardIndex, requestId: crypto.randomUUID(), timed };
    }
    start.mutate(pendingStart.current);
  }

  return (
    <>
      <p className="eyebrow"><ClipboardList aria-hidden="true" /> Solo ward map</p>
      <h1 ref={heading} tabIndex={-1}>{map.data.title}</h1>
      <Badge variant="secondary" className="mb-4 capitalize">{map.data.difficulty} difficulty</Badge>
      {!wards.length && (
        <p>Wards need at least two questions. Open the quiz in your
          {' '}<Link href="/study" className="toplink">study library</Link> to review it.</p>
      )}
      {wards.length > 0 && (
        <>
          <Card className="my-4 gap-3 bg-ward-mint">
            <CardContent className="grid gap-2">
              <p className="m-0 flex items-center gap-2 font-bold">
                <Trophy aria-hidden="true" className="text-primary" />
                {cleared} of {wards.length} wards cleared
              </p>
              <Progress value={cleared} max={wards.length} aria-label="Wards cleared" />
              {scored.questions > 0 && (
                <p className="m-0 font-semibold">
                  {Math.round(scored.weighted / scored.questions * 100) / 100}% best quiz accuracy
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    Across {scored.questions} of {scored.available} scored questions
                  </span>
                </p>
              )}
              <p className="m-0 text-sm text-muted-foreground">
                Reach {WARD_PASS_SCORE}% accuracy to unlock the next scored ward.
                Earn up to 100 extra points for a fast, correct answer.
              </p>
            </CardContent>
          </Card>
        </>
      )}
      {wards.length > 0 && (
        <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={timed} className="size-4 accent-ward-teal"
            onChange={event => setTimed(event.target.checked)} />
          Enable timer and speed points
        </label>
      )}
      {start.error && <p role="alert">{start.error.message}</p>}
      <ol className="grid gap-3 p-0 [list-style:none]">
        {wards.map(ward => (
          <li key={ward.index} className={`${panel} flex flex-wrap items-center
              justify-between gap-3 ${ward.isUnlocked ? 'border-l-4 border-l-primary' : ''}`}>
            <div>
              <h2 className="text-xl">{ward.title}</h2>
              {ward.isUnlocked && <span className="ward-unlocked inline-block rounded-md bg-ward-mint
                px-2 py-1 text-xs font-semibold text-primary">Ready to practice</span>}
              <p className="m-0 text-ward-muted">
                Ward {ward.index + 1} · {ward.questionCount} questions
                {ward.scoredQuestionCount === 0 && ' · Self-review'}
                {ward.bestScore !== null && ` · Best ${ward.bestScore}%`}
              </p>
            </div>
            {ward.activeAttemptId ? (
              <Button asChild className="min-h-11">
                <Link href={soloUrl(quizId, ward.activeAttemptId)} onClick={() => audio?.begin()}>Resume ward</Link>
              </Button>
            ) : ward.isUnlocked ? (
              <Button className="min-h-11" onClick={() => handleStart(ward.index)}
                disabled={start.isPending}>
                {ward.hasFinished ? 'Retry ward' : 'Start ward'}
              </Button>
            ) : (
              <span className="inline-flex items-center gap-2 text-ward-muted">
                <LockKeyhole aria-hidden="true" /> Locked
              </span>
            )}
          </li>
        ))}
      </ol>
      {map.data.hasMisses && <ReplayActions quizId={quizId} />}
      {!!map.data.previousAttempts?.length && (
        <section aria-labelledby="previous-attempts-heading">
          <h2 id="previous-attempts-heading">Previous attempts</h2>
          <ul className="grid list-none gap-2 p-0">
            {map.data.previousAttempts.map(attempt => (
              <li className={panel} key={attempt.id}>
                <Link href={soloUrl(quizId, attempt.id)} className="toplink">
                  {attempt.isComplete ? 'View results' : 'Resume attempt'} · {attempt.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function ScoreTotals({ attempt }: { attempt: IAttemptView }) {
  if (attempt.totalPoints === null) return null;
  return (
    <section className="my-4 rounded-xl bg-[#143c37] px-4 py-3 text-[#fffdfa]"
      aria-label="Current score">
      <p className="mb-2 inline-flex items-center gap-2 font-bold">
        <Trophy aria-hidden="true" className="text-[#f7ce72]" /> Solo scoreboard
      </p>
      <dl className="m-0 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-[#d9ecdf]">Accuracy points</dt>
          <dd className="m-0 text-xl font-bold tabular-nums"><StudyNumber value={attempt.accuracyPoints} /></dd>
        </div>
        <div>
          <dt className="text-[#d9ecdf]">Speed points</dt>
          <dd className="m-0 text-xl font-bold tabular-nums"><StudyNumber value={attempt.speedPoints} /></dd>
        </div>
        <div>
          <dt className="text-[#f7ce72]">Total points</dt>
          <dd className="m-0 text-xl font-bold tabular-nums"><StudyNumber value={attempt.totalPoints} /></dd>
        </div>
      </dl>
    </section>
  );
}

function WardScoreboard({ attempt }: { attempt: IAttemptView }) {
  const [page, setPage] = useState(0);
  const board = useQuery({
    queryKey: ['ward-scoreboard', attempt.quizId, attempt.wardIndex, attempt.id, page],
    queryFn: () => send(
      `/api/quizzes/${attempt.quizId}/wards?board=${attempt.wardIndex}&page=${page}`
        + `&attempt=${attempt.id}`,
      wardScoreboardSchema,
    ),
  });
  const formatter = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  return (
    <section className="mb-5" aria-labelledby="scoreboard-heading">
      {attempt.totalPoints !== null && <ScoreTotals attempt={attempt} />}
      <h3 id="scoreboard-heading" className="mt-4">{page === 0 ? 'Recent attempts' : 'Attempt history'}</h3>
      {board.isPending && <p role="status">Loading scoreboard…</p>}
      {board.error && <p role="alert">{board.error.message}</p>}
      <QuizImprovement accuracy={attempt.score} points={attempt.totalPoints}
        comparison={board.data?.comparison} />
      {board.data?.bestPoints != null && (
        <p><strong>Personal best</strong> · {board.data.bestPoints} points</p>
      )}
      {!!board.data?.recentAttempts.length && (
        <div className="overflow-x-auto rounded-lg border border-ward-line">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Recent attempts on this ward</caption>
            <thead className="bg-ward-mint text-ward-ink">
              <tr>
                <th scope="col" className="px-3 py-2">Attempt</th>
                <th scope="col" className="px-3 py-2 text-right">Accuracy</th>
                <th scope="col" className="px-3 py-2 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {board.data.recentAttempts.map(row => (
                <tr key={row.id} className="border-t border-ward-line">
                  <th scope="row" className="px-3 py-2 font-medium">
                    {row.id === attempt.id ? 'This attempt' : formatter.format(
                      new Date(row.completedAt),
                    )}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.accuracy === null ? 'Review' : `${row.accuracy}%`}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.points ?? (row.accuracy === null ? '—' : 'Accuracy only')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 0 || board.data?.hasOlderAttempts) && (
        <nav className="mt-3 flex flex-wrap items-center gap-3" aria-label="Attempt history">
          <Button type="button" variant="outline" className="min-h-11" disabled={page === 0 || board.isPending}
            onClick={() => setPage(current => current - 1)}>
            Newer attempts
          </Button>
          <span className="text-sm text-ward-muted" aria-live="polite">Page {page + 1}</span>
          <Button type="button" variant="outline" className="min-h-11"
            disabled={!board.data?.hasOlderAttempts} onClick={() => setPage(current => current + 1)}>
            Older attempts
          </Button>
        </nav>
      )}
    </section>
  );
}

function WardResults({ attempt, quizId }: {
  attempt: IAttemptView; quizId: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const reviewOnly = attempt.scoredQuestionCount === 0;
  const passed = reviewOnly || (attempt.score ?? 0) >= WARD_PASS_SCORE;
  const title = reviewOnly ? 'Review complete' : passed ? 'Ward cleared' : 'Keep practicing';
  return (
    <section className={panel} aria-labelledby="ward-result">
      <p className="eyebrow"><Check aria-hidden="true" /> Ward results</p>
      <h2 id="ward-result" ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <p>
        {attempt.score !== null && `${attempt.score}% accuracy · `}
        {passed ? 'Your progress is saved.' : `Reach ${WARD_PASS_SCORE}% to clear this ward.`}
      </p>
      <AnswerReview items={attempt.completedReview} questionCount={attempt.questionCount}
        legacyItems={attempt.partialCredit} referenceMode="private" quizId={quizId} />
      <WardScoreboard attempt={attempt} />
      {attempt.score !== null && attempt.score < 100 && <ReplayActions quizId={quizId} />}
      <Button asChild className="min-h-11"><Link href={soloUrl(quizId)}>Return to ward map</Link></Button>
    </section>
  );
}

function ActiveWard({ attemptId, quizId }: { attemptId: string; quizId: string }) {
  const endpoint = `/api/quiz-attempts/${attemptId}?quizId=${quizId}`;
  const client = useQueryClient();
  const key = ['attempt', attemptId, quizId];
  const attempt = useQuery({ queryKey: key, queryFn: () => send(endpoint, attemptViewSchema) });
  const update = useMutation({
    mutationFn: (action: TAttemptAction) => send(endpoint, attemptViewSchema, json('PATCH', action)),
    onSuccess: (saved) => {
      client.setQueryData(key, saved);
      if (saved.completedAt) void client.invalidateQueries({ queryKey: ['wards', quizId] });
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
  useQuizFocus(!attempt.isError && !attempt.data?.completedAt);
  useGameRun(Boolean(!attempt.isError && attempt.data && !attempt.data.completedAt
    && attempt.data.quizId === quizId), Boolean(attempt.data?.isPaused));
  if (attempt.isPending) return <HeartbeatLoading />;
  if (attempt.isError) return <p role="alert">{attempt.error.message}</p>;
  const saved = attempt.data;
  if (saved.quizId !== quizId) return <p role="alert">This attempt belongs to another quiz.</p>;
  return (
    <>
      <p className="eyebrow">{saved.isPreviousLayout ? 'Previous attempt'
        : `Ward ${saved.wardIndex + 1}`}</p>
      <h1>{saved.title}</h1>
      {update.error && <p role="alert">{update.error.message}</p>}
      {!saved.completedAt && saved.totalPoints !== null && <ScoreTotals attempt={saved} />}
      {saved.completedAt ? <WardResults attempt={saved} quizId={quizId} /> : (
        <WardQuestion key={saved.question.id} attempt={saved} isSaving={update.isPending}
          onAnswer={(choiceIds, response) => update.mutate({
            action: 'answer', questionId: saved.question.id, choiceIds, response,
          })}
          onTogglePause={() => update.mutate({
            action: saved.isPaused ? 'resume' : 'pause', questionId: saved.question.id,
          })}
          onNext={() => update.mutate({ action: 'advance', questionId: saved.question.id })} />
      )}
    </>
  );
}

export default function WardWorkspace({ quizId, attemptId }: {
  quizId: string;
  attemptId: string | null;
}) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return (
    <QueryClientProvider client={client}>
      <GameAudioProvider key={quizId}>
      {attemptId ? <ActiveWard quizId={quizId} attemptId={attemptId} />
        : <WardMap quizId={quizId} />}
      </GameAudioProvider>
    </QueryClientProvider>
  );
}
