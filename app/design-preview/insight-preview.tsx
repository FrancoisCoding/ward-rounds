'use client';

import NumberFlow from '@number-flow/react';
import { useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { useMotion } from '@/app/components/motion-provider';
import { exampleHistory } from './preview-data';

/** Preview the proposed insight hierarchy with explicitly illustrative, comparable attempts. */
export function InsightPreview() {
  const [period, setPeriod] = useState('30');
  const [measure, setMeasure] = useState('accuracy');
  const [isTableOpen, setTableOpen] = useState(false);
  const { mode, isReady } = useMotion();
  const attempts = exampleHistory.slice(period === '7' ? -2 : period === '30' ? -4 : 0);
  const isAccuracy = measure === 'accuracy';
  const value = isAccuracy ? attempts.at(-1)!.accuracy : attempts.at(-1)!.points;
  const gain = value - (isAccuracy ? attempts[0].accuracy : attempts[0].points);
  const path = attempts
    .map((attempt, index) => {
      const value = isAccuracy ? attempt.accuracy : attempt.points / 5;
      return `${index === 0 ? 'M' : 'L'} ${16 + (index * 328) / (attempts.length - 1)} ${140 - value * 1.15}`;
    })
    .join(' ');
  return (
    <section className="preview-insight grid gap-5" aria-labelledby="preview-insight-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="preview-insight-title" className="text-lg!">
          Practice history
        </h2>
        <Tabs value={period} onValueChange={(value) => setPeriod(String(value))}>
          <TabsList aria-label="History window" className="h-11!">
            {['7', '30', '90'].map((value) => (
              <TabsTrigger key={value} value={value} className="min-h-11 px-3!">
                {value}d
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="flex items-center gap-4">
        <Button
          variant={isAccuracy ? 'secondary' : 'ghost'}
          onClick={() => setMeasure('accuracy')}
          aria-pressed={isAccuracy}
        >
          Accuracy
        </Button>
        <Button
          variant={!isAccuracy ? 'secondary' : 'ghost'}
          onClick={() => setMeasure('points')}
          aria-pressed={!isAccuracy}
        >
          Game points
        </Button>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mb-1! text-xs text-muted-foreground">
            Latest {isAccuracy ? 'accuracy' : 'score'}
          </p>
          <p className="preview-metric">
            <NumberFlow
              value={value}
              suffix={isAccuracy ? '%' : ''}
              animated={isReady && mode === 'full'}
              respectMotionPreference={false}
            />
            {!isAccuracy && (
              <span className="ml-2 text-sm font-normal tracking-normal">points</span>
            )}
          </p>
        </div>
        <p
          className="flex items-center gap-1 rounded-md bg-ward-mint px-2 py-1 text-xs font-semibold text-primary"
          aria-label="Change from the first example attempt in this view"
        >
          <ArrowUpRight aria-hidden="true" className="size-3" />
          <NumberFlow
            value={gain}
            prefix="+"
            suffix={isAccuracy ? ' pp' : ' pts'}
            animated={isReady && mode === 'full'}
            respectMotionPreference={false}
          />
        </p>
      </div>
      <svg
        preserveAspectRatio="none"
        viewBox="0 0 360 160"
        className="preview-plot"
        aria-hidden="true"
      >
        {[25, 80, 140].map((y) => (
          <line key={y} x1="16" x2="344" y1={y} y2={y} stroke="var(--line)" strokeDasharray="3 5" />
        ))}
        <path d={path} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeLinejoin="round" />
        {attempts.map((attempt, index) => (
          <circle
            key={attempt.label}
            cx={16 + (index * 328) / (attempts.length - 1)}
            cy={140 - attempt.accuracy * 1.15}
            r="4"
            fill="var(--paper)"
            stroke="var(--teal)"
            strokeWidth="2"
          />
        ))}
      </svg>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Earlier attempts</span>
        <span>Latest</span>
      </div>
      <div className="grid gap-1 border-t border-border pt-4 text-xs text-muted-foreground">
        <p>Respiratory care · Ward 1 · Revision 1 · Untimed</p>
        <p>
          Illustrative history ·{' '}
          <NumberFlow
            value={attempts.length}
            animated={isReady && mode === 'full'}
            respectMotionPreference={false}
          />{' '}
          attempts in this example view
        </p>
      </div>
      <Button
        variant="ghost"
        className="justify-between"
        aria-expanded={isTableOpen}
        aria-controls="preview-history-table"
        onClick={() => setTableOpen((current) => !current)}
      >
        View example values <ChevronDown aria-hidden="true" className="size-4" />
      </Button>
      {isTableOpen && (
        <div id="preview-history-table" className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Illustrative attempts for the selected view</caption>
            <thead>
              <tr>
                <th className="py-2">Attempt</th>
                <th>Accuracy</th>
                <th>Game points</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((attempt) => (
                <tr key={attempt.label} className="border-t border-border">
                  <th className="py-2 font-normal">{attempt.label}</th>
                  <td>{attempt.accuracy}%</td>
                  <td>{attempt.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
