'use client';

import { useEffect, useState } from 'react';
import { useMotion } from './motion-provider';
import { MedicalAccent } from './medical-accent';
import { StudyNumber } from './study-number';

/** Reflect saved marks without granting points or disclosing a pending case outcome. */
export function QuizReward({
  isFresh,
  points,
  streak,
  isCorrect,
}: {
  isFresh: boolean;
  points: number;
  streak?: number;
  isCorrect: boolean;
}) {
  const { mode } = useMotion();
  const [hasFlightEnded, setFlightEnded] = useState(false);
  useEffect(() => {
    if (isFresh && mode !== 'full') setFlightEnded(true);
  }, [isFresh, mode]);
  return (
    <div
      className="relative my-3 overflow-hidden rounded-xl border border-border bg-card px-4"
      aria-label="Saved answer progress"
      role="region"
    >
      <MedicalAccent kind={isCorrect ? 'reward' : 'site'} isEnabled={isFresh} />
      {isFresh && points > 0 && mode === 'full' && !hasFlightEnded && (
        <span
          aria-hidden="true"
          onAnimationEnd={() => setFlightEnded(true)}
          className="reward-points pointer-events-none absolute right-4 top-3
          font-bold text-primary"
        >
          +{Math.round(points * 100) / 100} points ↑
        </span>
      )}
      {streak != null && streak >= 2 && (
        <p className="mt-0 text-sm font-semibold text-primary"><StudyNumber value={streak} /> correct answers in a row</p>
      )}
    </div>
  );
}
