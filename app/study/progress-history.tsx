'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { z } from 'zod';
import { useState, useTransition } from 'react';
import { CapturedProgressLoading } from '@/app/components/loading/captured-progress';
import { ProgressHistoryView } from './progress-history-view';

import { historyFiltersSchema, progressHistorySchema } from '@/lib/progress-history';
import { send } from './requests';

const HistoryCharts = dynamic(() => import('./history-charts'), {
  loading: () => <CapturedProgressLoading part="charts" label="Loading progress charts" />,
});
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
  if (history.isPending)
    return <CapturedProgressLoading part="history" label="Loading practice history" />;
  return (
    <ProgressHistoryView
      setId={setId}
      days={days}
      data={data}
      quiz={quiz}
      revision={revision}
      timed={timed}
      cohorts={cohorts}
      requestedSeries={requestedSeries}
      selected={selected}
      revisions={revisions}
      timezone={timezone}
      isNavigating={isNavigating}
      isFetching={history.isFetching}
      isPlaceholderData={history.isPlaceholderData}
      isResultsOpen={isResultsOpen}
      errorMessage={history.isError ? history.error.message : undefined}
      charts={selected ? <HistoryCharts key={selected.key} cohort={selected} /> : null}
      onResultsOpenChange={setResultsOpen}
      onFilter={handleFilter}
      onReset={handleReset}
      onRetry={() => history.refetch()}
    />
  );
}
