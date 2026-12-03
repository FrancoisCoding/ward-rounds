'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { z } from 'zod';
import { useState, useTransition } from 'react';
import { Button } from '@/app/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { Skeleton } from '@/app/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import { historyDays, historyFiltersSchema, progressHistorySchema } from '@/lib/progress-history';
import { soloUrl } from '@/lib/solo-url';
import { send } from './requests';

const HistoryCharts = dynamic(() => import('./history-charts'), {
  loading: () => <Skeleton className="h-72 w-full" aria-label="Loading progress charts" />,
});
const resultDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' });
const scoreFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

/** Show complete-window history without comparing different quizzes, wards, revisions, or rules. */
export function ProgressHistory({ setId }: { setId: string }) {
  const [isNavigating, startTransition] = useTransition();
  const [isResultsOpen, setResultsOpen] = useState(false);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const days =
    historyFiltersSchema.shape.days.safeParse(params.get('historyDays') ?? undefined).data ?? 30;
  const requestedQuiz = params.get('historyQuiz');
  const query = new URLSearchParams({ days: String(days) });
  if (requestedQuiz) query.set('quizId', requestedQuiz);
  const history = useQuery({
    queryKey: ['progress-history', setId, days, requestedQuiz],
    placeholderData: keepPreviousData,
    queryFn: () => send(`/api/study-sets/${setId}/history?${query}`, progressHistorySchema),
  });
  const data = history.data;
  const quiz = data?.quizzes.find((item) => item.id === (requestedQuiz ?? data.selectedQuizId));
  const requestedRevision = z.coerce
    .number()
    .int()
    .nonnegative()
    .safeParse(params.get('historyRevision') ?? undefined).data;
  const revision = requestedRevision ?? quiz?.currentRevision;
  const timed = params.get('historyTiming') !== 'untimed';
  const cohorts =
    data?.cohorts.filter(
      (item) =>
        data.selectedQuizId === quiz?.id && item.revision === revision && item.timed === timed,
    ) ?? [];
  const requestedSeries = params.get('historySeries');
  const selected = requestedSeries
    ? cohorts.find((item) => item.key === requestedSeries)
    : cohorts[0];
  const revisions = [
    ...new Set(
      [
        quiz?.currentRevision,
        revision,
        ...(data?.selectedQuizId === quiz?.id
          ? (data?.cohorts.map((item) => item.revision) ?? [])
          : []),
      ].filter((value): value is number => value !== undefined),
    ),
  ].sort((left, right) => right - left);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function handleFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    if (key !== 'historyQuiz' && quiz) next.set('historyQuiz', quiz.id);
    if (key === 'historyDays' && selected) next.set('historySeries', selected.key);
    if (key !== 'historyDays') next.delete('historySeries');
    if (key === 'historyQuiz') next.delete('historyRevision');
    if (key === 'historySeries') next.set(key, value);
    startTransition(() => router.replace(pathname + '?' + next.toString(), { scroll: false }));
  }
  function handleReset() {
    const next = new URLSearchParams(params.toString());
    for (const key of [
      'historyDays',
      'historyQuiz',
      'historyRevision',
      'historyTiming',
      'historySeries',
    ])
      next.delete(key);
    startTransition(() =>
      router.replace(pathname + (next.size ? '?' + next : ''), { scroll: false }),
    );
  }
  return (
    <section
      aria-labelledby="history-heading"
      aria-busy={isNavigating || history.isFetching}
      className="mb-8 grid min-w-0 gap-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="history-heading" className="mb-1 mt-0 text-2xl">
            Practice history
          </h2>
          <p className="m-0 text-sm text-muted-foreground">
            Compare completed attempts for one quiz and ward.
          </p>
        </div>
        <nav aria-label="History window" className="flex gap-1">
          {historyDays.map((window) => (
            <Button
              key={window}
              variant={days === window ? 'secondary' : 'ghost'}
              className="min-h-11"
              aria-pressed={days === window}
              disabled={isNavigating}
              onClick={() => handleFilter('historyDays', String(window))}
            >
              {window} days
            </Button>
          ))}
        </nav>
      </header>
      {history.isPending && (
        <div role="status" aria-label="Loading practice history">
          <Skeleton className="h-72 w-full" />
        </div>
      )}
      {history.isError && (
        <div role="alert">
          <p>{history.error.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => history.refetch()}>
              Retry history
            </Button>
            <Button variant="ghost" onClick={handleReset}>
              Reset history filters
            </Button>
          </div>
        </div>
      )}
      {data && !history.isPlaceholderData && !quiz && (
        <div className="border-y border-border py-6">
          <h3 className="mt-0 text-lg">Your practice history starts here</h3>
          <p className="text-sm text-muted-foreground">
            Create a quiz and complete a scored ward to see your results over time.
          </p>
          <Button asChild variant="outline">
            <Link href={'/study?view=quizzes&setId=' + setId}>Open quizzes</Link>
          </Button>
        </div>
      )}
      {data && quiz && (
        <>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_.8fr_1.6fr]">
            <label className="grid min-w-0 gap-1 text-sm font-semibold">
              Quiz
              <NativeSelect
                disabled={isNavigating}
                value={quiz.id}
                onChange={(event) => handleFilter('historyQuiz', event.target.value)}
                className="min-h-11 w-full"
              >
                {data.quizzes.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>
                    {item.title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold">
              Revision
              <NativeSelect
                disabled={isNavigating || history.isPlaceholderData}
                value={revision}
                onChange={(event) => handleFilter('historyRevision', event.target.value)}
                className="min-h-11"
              >
                {revisions.map((item) => (
                  <NativeSelectOption key={item} value={item}>
                    Revision {item + 1}
                    {item === quiz.currentRevision
                      ? ' · Current'
                      : item < quiz.currentRevision
                        ? ' · Historical'
                        : ' · Unavailable'}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold">
              Timing
              <NativeSelect
                disabled={isNavigating || history.isPlaceholderData}
                value={timed ? 'timed' : 'untimed'}
                onChange={(event) => handleFilter('historyTiming', event.target.value)}
                className="min-h-11"
              >
                <NativeSelectOption value="timed">Timed</NativeSelectOption>
                <NativeSelectOption value="untimed">Untimed</NativeSelectOption>
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold">
              Ward and scoring rules
              <NativeSelect
                value={selected?.key ?? requestedSeries ?? ''}
                disabled={isNavigating || history.isPlaceholderData || !cohorts.length}
                onChange={(event) => handleFilter('historySeries', event.target.value)}
                className="min-h-11"
              >
                {!selected && (
                  <NativeSelectOption value={requestedSeries ?? ''}>
                    No results for this selection
                  </NativeSelectOption>
                )}
                {cohorts.map((item) => (
                  <NativeSelectOption key={item.key} value={item.key}>
                    Questions {item.questionStart + 1}–{item.questionStart + item.questionCount} ·
                    Scoring v{item.scoringVersion}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          </div>
          {history.isPlaceholderData ? (
            <div role="status" aria-label="Loading selected history">
              <Skeleton className="h-72 w-full" />
            </div>
          ) : (
            <>
              <p className="m-0 text-sm text-muted-foreground">
                {quiz.difficulty.charAt(0).toUpperCase() + quiz.difficulty.slice(1)} difficulty ·
                Revision {(revision ?? quiz.currentRevision) + 1} · {timed ? 'Timed' : 'Untimed'}.{' '}
                Window: {resultDate.format(new Date(data.from))}–
                {resultDate.format(new Date(data.to))}. Times shown in {timezone}.
              </p>
              {!selected?.results.length ? (
                <div className="border-y border-border py-6" role="status">
                  No completed scored attempts match these filters. Try another timing mode,
                  revision, or window.
                </div>
              ) : (
                <>
                  <p className="m-0 text-sm" role="status">
                    {selected.results.length} comparable completed{' '}
                    {selected.results.length === 1
                      ? "attempt. One result isn't a trend."
                      : 'attempts. Missing days are not zero scores.'}
                  </p>
                  <HistoryCharts key={selected.key} cohort={selected} />
                  <details
                    className="min-w-0"
                    open={isResultsOpen}
                    onToggle={(event) => setResultsOpen(event.currentTarget.open)}
                  >
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
                      View results table
                    </summary>
                    <Table>
                      <TableCaption>
                        All {selected.results.length} results in this window. Revision{' '}
                        {selected.revision + 1}, questions {selected.questionStart + 1}–
                        {selected.questionStart + selected.questionCount},{' '}
                        {timed ? 'timed' : 'untimed'}, scoring v{selected.scoringVersion}. Times in{' '}
                        {timezone}.
                      </TableCaption>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Completed</TableHead>
                          <TableHead className="text-right">Accuracy (%)</TableHead>
                          <TableHead className="text-right">Game points</TableHead>
                          <TableHead>Attempt</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selected.results.map((result) => (
                          <TableRow key={result.id}>
                            <TableCell className="whitespace-normal">
                              {resultDate.format(new Date(result.completedAt))}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {scoreFormat.format(result.accuracy)}%
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {result.points === null
                                ? 'Not recorded'
                                : scoreFormat.format(result.points)}
                            </TableCell>
                            <TableCell>
                              <Link
                                href={soloUrl(quiz.id, result.id)}
                                className="toplink inline-flex min-h-11 items-center"
                              >
                                View result
                              </Link>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </details>
                  <p className="m-0 text-xs text-muted-foreground">
                    Vocabulary self-ratings and unfinished attempts are excluded. Different
                    revisions, wards, timing modes, and scoring rules are kept separate.
                  </p>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
