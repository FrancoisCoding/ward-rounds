'use client';

import { useEffect, useState } from 'react';
import { useMotion } from './motion-provider';
import { StudyNumber } from './study-number';

/** Reflect saved marks without granting points or disclosing a pending case outcome. */
export function QuizReward({
  isFresh,
  points,
  streak,
}: {
  isFresh: boolean;
  points: number;
  streak?: number;
}) {
  const { mode } = useMotion();
  const [hasFlightEnded, setFlightEnded] = useState(false);
  useEffect(() => {
    if (isFresh && mode !== 'full') setFlightEnded(true);
  }, [isFresh, mode]);
  const hasStreak = streak != null && streak >= 2;
  const shouldShowPoints = isFresh && points > 0 && mode === 'full' && !hasFlightEnded;
  if (!hasStreak && !shouldShowPoints) return null;
  return (
    <div
      className="my-3 flex flex-wrap items-center gap-x-4 gap-y-2 py-2"
      aria-label="Saved answer progress"
      role="region"
    >
      {shouldShowPoints && (
        <span
          aria-hidden="true"
          onAnimationEnd={() => setFlightEnded(true)}
          className="reward-points pointer-events-none inline-block font-bold text-primary"
        >
          +{Math.round(points * 100) / 100} points ↑
        </span>
      )}
      {hasStreak && (
        <p className="mt-0 text-sm font-semibold text-primary">
          <StudyNumber value={streak} /> correct answers in a row
        </p>
      )}
    </div>
  );
}
