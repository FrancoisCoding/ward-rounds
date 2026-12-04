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
      className="gap-0 border-primary bg-primary py-0 text-primary-foreground shadow-none"
    >
      <CardContent className="p-4">
        <dl
          className="m-0 flex items-center justify-between gap-4 lg:block"
          aria-live="polite"
          aria-atomic="true"
        >
          <dt className="m-0 flex items-center gap-2 text-sm font-semibold lg:mb-3">
            <Trophy aria-hidden="true" className="size-5" /> Points
          </dt>
          <dd className="m-0 text-5xl font-bold leading-none">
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
  ...score
}: IQuizPointsProps & {
  children: ReactNode;
}) {
  if (score.points === null || score.scoredQuestionCount === 0) return children;
  return (
    <div className="quiz-play-layout">
      <QuizPoints {...score} />
      <div className="min-w-0 quiz-play-question">{children}</div>
    </div>
  );
}
