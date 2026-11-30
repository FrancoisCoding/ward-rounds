import type { IQuizQuestion } from './quiz-contract';

export const POINTS_FOR_CORRECT_ANSWER = 100;
export const MAX_SPEED_POINTS = 100;

export type TScoredFormat = Exclude<IQuizQuestion['format'], 'short_response'>;

const speedWindowsMs: Record<TScoredFormat, number> = {
  multiple_choice: 30_000,
  select_all: 45_000,
};

export function scoreSelectedAnswer(format: TScoredFormat, selectedIds: string[],
  correctIds: string[], elapsedMs: number | null) {
  const selected = new Set(selectedIds);
  const isCorrect = selected.size > 0 && selected.size === selectedIds.length
    && selected.size === correctIds.length && correctIds.every(id => selected.has(id));
  if (!isCorrect) return { accuracyPoints: 0, speedPoints: 0 };
  const window = speedWindowsMs[format];
  const remaining = elapsedMs === null ? 0 : Math.max(0, window - Math.max(0, elapsedMs));
  return {
    accuracyPoints: POINTS_FOR_CORRECT_ANSWER,
    speedPoints: Math.floor(MAX_SPEED_POINTS * remaining / window),
  };
}
