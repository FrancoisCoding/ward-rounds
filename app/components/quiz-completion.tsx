import type { IAttemptView } from '@/lib/ward-contract';
import { MedicalAccent } from './medical-accent';

/** Celebrate completion without hiding results or delaying another round. */
export function QuizCompletion({ isFresh }: { isFresh: boolean }) {
  return <MedicalAccent kind="complete" isEnabled={isFresh} />;
}

/** Recognize only improvements over an authorized, comparable earlier best. */
export function QuizImprovement({
  accuracy,
  points,
  comparison,
}: {
  accuracy: number | null;
  points: number | null;
  comparison: IAttemptView['comparison'];
}) {
  const accuracyGain =
    accuracy != null && comparison?.accuracy != null
      ? Math.round((accuracy - comparison.accuracy) * 100) / 100
      : 0;
  const pointsGain =
    points != null && comparison?.points != null
      ? Math.round((points - comparison.points) * 100) / 100
      : 0;
  if (accuracyGain <= 0 && pointsGain <= 0) return null;
  return (
    <p className="rounded-lg bg-ward-mint p-3 font-semibold text-primary">
      Personal improvement ·{' '}
      {[
        accuracyGain > 0 ? '+' + accuracyGain + ' percentage points accuracy' : '',
        pointsGain > 0 ? '+' + pointsGain + ' game points' : '',
      ]
        .filter(Boolean)
        .join(' · ')}{' '}
      against your earlier best in this scoring and timing mode.
    </p>
  );
}
