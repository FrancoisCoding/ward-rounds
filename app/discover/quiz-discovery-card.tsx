import { Heart } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent } from '@/app/components/ui/card';
import { publicQuizUrl } from '@/lib/quiz-publication';
import type { TDiscoveryQuiz } from '@/lib/quiz-discovery';

interface IQuizDiscoveryCardProps {
  quiz: TDiscoveryQuiz;
  players?: number;
}

/** Make a public quiz a single native navigation target with visible aggregate engagement. */
export function QuizDiscoveryCard({ quiz, players }: IQuizDiscoveryCardProps) {
  const Heading = players == null ? 'h2' : 'h3';
  return (
    <Link
      href={publicQuizUrl(quiz.id)}
      prefetch={false}
      aria-label={quiz.title}
      className="group block h-full min-w-0 rounded-xl outline-offset-4 focus-visible:outline-2
        focus-visible:outline-primary"
    >
      <Card
        className={
          'h-full transition-colors group-hover:border-primary ' +
          (players == null ? '' : 'border-primary/30 bg-ward-mint')
        }
      >
        <CardContent className="flex h-full flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="capitalize">
              {quiz.difficulty}
            </Badge>
            <Badge variant="outline">{quiz.questionCount} questions</Badge>
          </div>
          <Heading className="m-0 wrap-anywhere text-xl group-hover:underline underline-offset-4">
            {quiz.title}
          </Heading>
          <p className="m-0 wrap-anywhere text-sm text-muted-foreground">By {quiz.displayName}</p>
          {quiz.description && (
            <p className="m-0 line-clamp-3 wrap-anywhere text-sm">{quiz.description}</p>
          )}
          {quiz.topic && <p className="m-0 text-xs text-muted-foreground">{quiz.topic}</p>}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Heart className="size-4 text-primary" aria-hidden="true" />
              <span>
                <strong>{quiz.likes}</strong> {quiz.likes === 1 ? 'like' : 'likes'}
              </span>
            </span>
            {players != null && (
              <span className="text-muted-foreground">
                {players} {players === 1 ? 'student' : 'students'} completed
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
