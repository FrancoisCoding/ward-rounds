import { Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { StudyNumber } from './study-number';
import { Card, CardContent } from './ui/card';

interface IQuizPointsProps {
  points: number | null;
  scoredQuestionCount: number;
}

/** Display only the disclosed total available for a scored run. */
export function QuizPoints({ points, scoredQuestionCount }: IQuizPointsProps) {
  if (points === null || scoredQuestionCount === 0) return null;
  return (
    <Card
      role="region"
      aria-label="Current score"
      data-quiz-points
      className="gap-0 py-0"
    >
      <CardContent className="p-4">
        <dl
          className="m-0 flex items-center justify-between gap-4 lg:block"
          aria-live="polite"
          aria-atomic="true"
        >
          <dt className="pixel-label m-0 flex items-center gap-2 text-ward-muted lg:mb-3">
            <Trophy aria-hidden="true" className="size-4" /> Points
          </dt>
          <dd className="font-display m-0 text-5xl leading-none text-gold">
            <StudyNumber value={points} />
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}

/** Keep points beside the question on desktop and first in reading order on small screens. */
export function QuizPlayLayout({
  children,
  goal,
  ...score
}: IQuizPointsProps & {
  children: ReactNode;
  goal?: string;
}) {
  if (score.points === null || score.scoredQuestionCount === 0) return children;
  return (
    <div className="quiz-play-layout">
      <div className="quiz-play-aside">
        <QuizPoints {...score} />
        {goal && (
          <Card role="region" aria-label="To clear this ward" className="gap-0 py-0">
            <CardContent className="grid gap-2 p-4">
              <p className="pixel-label m-0 text-ward-muted">To clear</p>
              <p className="m-0 text-sm font-bold">{goal}</p>
            </CardContent>
          </Card>
        )}
      </div>
      <div className="min-w-0 quiz-play-question">{children}</div>
    </div>
  );
}
