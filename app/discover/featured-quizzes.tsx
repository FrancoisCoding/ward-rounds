import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { discoveryUrl, type TDiscoveryFilters, type TFeaturedQuizzes } from '@/lib/quiz-discovery';
import { QuizDiscoveryCard } from './quiz-discovery-card';

interface IFeaturedQuizzesProps {
  filters: TDiscoveryFilters;
  quizzes: TFeaturedQuizzes | null;
}

/** Display the most-practiced public quizzes for the selected rolling window. */
export function FeaturedQuizzes({ filters, quizzes }: IFeaturedQuizzesProps) {
  const days = filters.period === 'month' ? 30 : 7;
  return (
    <section aria-labelledby="featured-heading" className="mb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="featured-heading" className="mb-1 text-2xl">Featured quizzes</h2>
          <p className="m-0 text-sm text-ward-muted">
            Popular with students over the last {days} days.
          </p>
        </div>
        <nav aria-label="Featured period" className="flex gap-2">
          {(['week', 'month'] as const).map(period => (
            <Button key={period} asChild className="min-h-11"
              variant={filters.period === period ? 'secondary' : 'outline'}>
              <Link href={discoveryUrl({ ...filters, period }, 1)}
                aria-current={filters.period === period ? 'page' : undefined}>
                {period === 'week' ? 'This Week' : 'This Month'}
              </Link>
            </Button>
          ))}
        </nav>
      </div>
      {quizzes === null ? (
        <div role="alert">
          <p>Could not load Featured quizzes.</p>
          <a className="toplink" href={discoveryUrl(filters, 1)}>Try Featured again</a>
        </div>
      ) : quizzes.length === 0 ? (
        <p className="rounded-lg border border-ward-line bg-card p-4 text-sm text-ward-muted">
          No student quiz completions in the last {days} days yet.
        </p>
      ) : (
        <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map(quiz => (
            <li key={quiz.id} className="min-w-0">
              <QuizDiscoveryCard quiz={quiz} players={quiz.players} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
