'use client';

import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer } from '@/app/components/ui/chart';
import { StudyNumber } from '@/app/components/study-number';
import type { THistoryCohort } from '@/lib/progress-history';

interface IHistoryChartsProps {
  cohort: THistoryCohort;
}
const scoreFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const tickDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'long',
});

/** Keep accuracy and game points on separate scales, using only actual completion timestamps. */
export default function HistoryCharts({ cohort }: IHistoryChartsProps) {
  const rows = cohort.results.map((result) => ({
    ...result,
    timestamp: Date.parse(result.completedAt),
  }));
  const latest = rows.at(-1);
  if (!latest) return null;
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      {(['accuracy', 'points'] as const).map((measure) => {
        const title = measure === 'accuracy' ? 'Accuracy' : 'Game points';
        const value = latest[measure];
        return (
          <section
            key={measure}
            aria-label={title + ' history'}
            className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6"
          >
            <h3 className="mb-2 mt-0 text-base">{title}</h3>
            {value === null ? (
              <p className="text-sm text-muted-foreground">
                This scoring version saved accuracy only. No game-point scores are inferred.
              </p>
            ) : (
              <>
                <p className="mb-0 mt-0 text-3xl font-semibold tabular-nums">
                  <StudyNumber
                    value={value}
                    format={{ maximumFractionDigits: 2 }}
                    suffix={measure === 'accuracy' ? '%' : undefined}
                  />
                </p>
                <p className="mb-4 mt-1 text-xs text-muted-foreground">Latest completed result</p>
                <ChartContainer
                  config={{ [measure]: { label: title, color: 'var(--teal)' } }}
                  className="h-52 w-full aspect-auto [&_.recharts-surface:focus-visible]:outline-2
                [&_.recharts-surface:focus-visible]:outline-primary"
                  role="group"
                  aria-label={title + ' chart. Use arrow keys or the results table.'}
                >
                  <LineChart
                    data={rows}
                    accessibilityLayer
                    margin={{ top: 12, right: 12, bottom: 8, left: 0 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      scale="time"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={(timestamp: number) => tickDate.format(timestamp)}
                      minTickGap={40}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={measure === 'accuracy' ? [0, 100] : [0, 'auto']}
                      width={44}
                      tickLine={false}
                      axisLine={false}
                      unit={measure === 'accuracy' ? '%' : undefined}
                    />
                    <Tooltip
                      formatter={(value) =>
                        typeof value === 'number' ? scoreFormat.format(value) : 'Not recorded'
                      }
                      labelFormatter={(label) => fullDate.format(Number(label))}
                      contentStyle={{
                        background: 'var(--paper)',
                        borderColor: 'var(--line)',
                        borderRadius: 8,
                      }}
                    />
                    <Line
                      dataKey={measure}
                      name={title}
                      unit={measure === 'accuracy' ? '%' : ' points'}
                      type="linear"
                      stroke="var(--color-accuracy, var(--color-points))"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ChartContainer>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
