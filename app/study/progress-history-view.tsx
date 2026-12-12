import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import { CapturedProgressLoading } from '@/app/components/loading/captured-progress';
import { historyDays, type TProgressHistory, type THistoryCohort } from '@/lib/progress-history';
import { soloUrl } from '@/lib/solo-url';

const resultDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' });
const scoreFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
type THistoryQuiz = TProgressHistory['quizzes'][number];
interface IHistoryResultsProps {
  data: TProgressHistory;
  quiz: THistoryQuiz;
  revision?: number;
  timed: boolean;
  selected?: THistoryCohort;
  timezone: string;
  charts: ReactNode;
  isResultsOpen: boolean;
  onResultsOpenChange: (isOpen: boolean) => void;
}

/** Present comparable results, preserving the closed table and separate chart scales. */
export function HistoryResults({
  data,
  quiz,
  revision,
  timed,
  selected,
  timezone,
  charts,
  isResultsOpen,
  onResultsOpenChange,
}: IHistoryResultsProps) {
  return (
    <>
      <p className="m-0 text-sm text-muted-foreground">
        {quiz.difficulty.charAt(0).toUpperCase() + quiz.difficulty.slice(1)} difficulty · Revision{' '}
        {(revision ?? quiz.currentRevision) + 1} · {timed ? 'Timed' : 'Untimed'}. Window:{' '}
        {resultDate.format(new Date(data.from))}–{resultDate.format(new Date(data.to))}. Times shown
        in {timezone}.
      </p>
      {!selected?.results.length ? (
        <div className="border-y border-border py-6" role="status">
          No completed scored attempts match these filters. Try another timing mode, revision, or
          window.
        </div>
      ) : (
        <>
          <p className="m-0 text-sm" role="status">
            {selected.results.length} comparable completed{' '}
            {selected.results.length === 1
              ? "attempt. One result isn't a trend."
              : 'attempts. Missing days are not zero scores.'}
          </p>
          {charts}
          <details
            className="min-w-0"
            open={isResultsOpen}
            onToggle={(event) => onResultsOpenChange(event.currentTarget.open)}
          >
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
              View results table
            </summary>
            <Table>
              <TableCaption>
                All {selected.results.length} results in this window. Revision{' '}
                {selected.revision + 1}, questions {selected.questionStart + 1}–
                {selected.questionStart + selected.questionCount}, {timed ? 'timed' : 'untimed'},
                scoring v{selected.scoringVersion}. Times in {timezone}.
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
                      {result.points === null ? 'Not recorded' : scoreFormat.format(result.points)}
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
            Vocabulary self-ratings and unfinished attempts are excluded. Different revisions,
            wards, timing modes, and scoring rules are kept separate.
          </p>
        </>
      )}
    </>
  );
}

interface IProgressHistoryViewProps {
  setId: string;
  days: TProgressHistory['days'];
  data?: TProgressHistory;
  quiz?: THistoryQuiz;
  revision?: number;
  timed: boolean;
  cohorts: THistoryCohort[];
  requestedSeries: string | null;
  selected?: THistoryCohort;
  revisions: number[];
  timezone: string;
  isNavigating: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  isResultsOpen: boolean;
  errorMessage?: string;
  charts: ReactNode;
  onResultsOpenChange: (isOpen: boolean) => void;
  onFilter: (key: string, value: string) => void;
  onReset: () => void;
  onRetry: () => void;
}

/** Present history controls and results without fetching, routing, or chart-loading controllers. */
export function ProgressHistoryView({
  setId,
  days,
  data,
  quiz,
  revision,
  timed,
  cohorts,
  requestedSeries,
  selected,
  revisions,
  timezone,
  isNavigating,
  isFetching,
  isPlaceholderData,
  isResultsOpen,
  errorMessage,
  charts,
  onResultsOpenChange,
  onFilter,
  onReset,
  onRetry,
}: IProgressHistoryViewProps) {
  return (
    <section
      aria-labelledby="history-heading"
      aria-busy={isNavigating || isFetching}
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
              onClick={() => onFilter('historyDays', String(window))}
            >
              {window} days
            </Button>
          ))}
        </nav>
      </header>
      {Boolean(errorMessage) && (
        <div role="alert">
          <p>{errorMessage}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onRetry}>
              Retry history
            </Button>
            <Button variant="ghost" onClick={onReset}>
              Reset history filters
            </Button>
          </div>
        </div>
      )}
      {data && !isPlaceholderData && !quiz && (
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
              <span>Quiz</span>
              <NativeSelect
                disabled={isNavigating}
                value={quiz.id}
                onChange={(event) => onFilter('historyQuiz', event.target.value)}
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
              <span>Revision</span>
              <NativeSelect
                disabled={isNavigating || isPlaceholderData}
                value={revision}
                onChange={(event) => onFilter('historyRevision', event.target.value)}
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
              <span>Timing</span>
              <NativeSelect
                disabled={isNavigating || isPlaceholderData}
                value={timed ? 'timed' : 'untimed'}
                onChange={(event) => onFilter('historyTiming', event.target.value)}
                className="min-h-11"
              >
                <NativeSelectOption value="timed">Timed</NativeSelectOption>
                <NativeSelectOption value="untimed">Untimed</NativeSelectOption>
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold">
              <span>Ward and scoring rules</span>
              <NativeSelect
                value={selected?.key ?? requestedSeries ?? ''}
                disabled={isNavigating || isPlaceholderData || !cohorts.length}
                onChange={(event) => onFilter('historySeries', event.target.value)}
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
          {isPlaceholderData ? (
            <CapturedProgressLoading part="results" label="Loading selected history" />
          ) : (
            <HistoryResults
              data={data}
              quiz={quiz}
              revision={revision}
              timed={timed}
              selected={selected}
              timezone={timezone}
              charts={charts}
              isResultsOpen={isResultsOpen}
              onResultsOpenChange={onResultsOpenChange}
            />
          )}
        </>
      )}
    </section>
  );
}
