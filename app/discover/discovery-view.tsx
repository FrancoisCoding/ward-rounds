import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { Card, CardContent } from '@/app/components/ui/card';
import {
  discoveryUrl,
  discoveryFiltersSchema,
  type TDiscoveryFilters,
  type TFeaturedQuizzes,
  type discoveryResultsSchema,
} from '@/lib/quiz-discovery';
import { FeaturedQuizzes } from './featured-quizzes';
import { QuizDiscoveryCard } from './quiz-discovery-card';

export const discoveryPageClassName = 'mx-auto w-full max-w-6xl px-4 py-8 sm:px-6';

/** Present public search, featured cards, and pagination without running source queries. */
export function DiscoveryView({
  filters,
  showFeatured,
  featured,
  results,
  errorMessage,
}: {
  filters: TDiscoveryFilters;
  showFeatured: boolean;
  featured: TFeaturedQuizzes | null;
  results: ReturnType<typeof discoveryResultsSchema.parse> | null;
  errorMessage?: string;
}) {
  return (
    <div className="flow-root">
      <h1 className="text-4xl sm:text-5xl">Discover quizzes</h1>
      <p className="text-ward-muted">Find practice shared by other nursing and medical students.</p>
      <form
        action="/discover"
        method="get"
        className="mb-6 grid items-end gap-3 rounded-lg border border-ward-line bg-card p-4
            sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        {filters.setId && <input type="hidden" name="setId" value={filters.setId} />}
        {filters.period === 'month' && <input type="hidden" name="period" value="month" />}
        <label className="grid gap-1 font-semibold">
          <span>Search quizzes</span>
          <Input
            name="q"
            defaultValue={filters.q}
            maxLength={160}
            className="min-h-11"
            placeholder="Title, description, or tags"
          />
        </label>
        <label className="grid gap-1 font-semibold">
          <span>Difficulty</span>
          <NativeSelect name="difficulty" defaultValue={filters.difficulty} className="min-h-11">
            <NativeSelectOption value="">All difficulties</NativeSelectOption>
            <NativeSelectOption value="easy">Easy</NativeSelectOption>
            <NativeSelectOption value="medium">Medium</NativeSelectOption>
            <NativeSelectOption value="hard">Hard</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="grid gap-1 font-semibold">
          <span>Topic</span>
          <Input
            name="topic"
            defaultValue={filters.topic}
            maxLength={80}
            className="min-h-11"
            placeholder="Any topic"
          />
        </label>
        <Button className="min-h-11">Search</Button>
      </form>
      {showFeatured && <FeaturedQuizzes filters={filters} quizzes={featured} />}
      {errorMessage ? (
        <div role="alert">
          <p>{errorMessage}</p>
          <Link
            href={discoveryUrl(discoveryFiltersSchema.parse({ setId: filters.setId }), 1)}
            className="toplink"
          >
            Reset search
          </Link>
        </div>
      ) : (
        results && (
          <>
            <p role="status" className="text-sm text-ward-muted">
              {results.total} {results.total === 1 ? 'quiz' : 'quizzes'} found
            </p>
            {!results.items.length && (
              <Card>
                <CardContent>
                  <h2 className="text-2xl">No quizzes found</h2>
                  <p>Try another search or clear your filters.</p>
                  <Link
                    href={discoveryUrl(discoveryFiltersSchema.parse({ setId: filters.setId }), 1)}
                    className="toplink"
                  >
                    Clear filters
                  </Link>
                </CardContent>
              </Card>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.items.map((quiz) => (
                <QuizDiscoveryCard key={quiz.id} quiz={quiz} />
              ))}
            </div>
            <nav aria-label="Search result pages" className="mt-6 flex items-center gap-3">
              {filters.page > 1 && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link href={discoveryUrl(filters, filters.page - 1)}>Previous</Link>
                </Button>
              )}
              {results.total > 12 && <span>Page {filters.page}</span>}
              {filters.page * 12 < results.total && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link href={discoveryUrl(filters, filters.page + 1)}>Next</Link>
                </Button>
              )}
            </nav>
          </>
        )
      )}
    </div>
  );
}
