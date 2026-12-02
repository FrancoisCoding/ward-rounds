import Link from 'next/link';
import { SiteHeader } from '@/app/components/site-header';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { Card, CardContent } from '@/app/components/ui/card';
import { discoveryFiltersSchema, discoveryResultsSchema, discoveryUrl, featuredQuizzesSchema } from '@/lib/quiz-discovery';
import { publicQuizUrl } from '@/lib/quiz-publication';
import { createSupabase } from '@/lib/server/supabase';
import { FeaturedQuizzes } from './featured-quizzes';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Discover practice quizzes',
  alternates: { canonical: '/discover' },
  description: 'Find nursing and medical practice quizzes shared by students.',
};

export default async function DiscoveryPage({ searchParams }: PageProps<'/discover'>) {
  const parsed = discoveryFiltersSchema.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : discoveryFiltersSchema.parse({});
  const supabase = await createSupabase();
  const showFeatured = parsed.success && !filters.q && !filters.difficulty
    && !filters.topic && filters.page === 1;
  const [response, featuredResponse] = await Promise.all([
    parsed.success && supabase ? supabase.rpc('search_public_quizzes', {
      search_text: filters.q, difficulty_filter: filters.difficulty,
      topic_filter: filters.topic, page_number: filters.page,
    }) : null,
    showFeatured && supabase ? supabase.rpc('read_featured_quizzes', {
      window_days: filters.period === 'month' ? 30 : 7,
    }) : null,
  ]);
  const featured = featuredQuizzesSchema.safeParse(featuredResponse?.data);
  const results = discoveryResultsSchema.safeParse(response?.data);
  const hasError = !parsed.success || !results.success || Boolean(response?.error);

  return (
    <>
      <SiteHeader current="discover" />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" id="main">
        <h1 className="text-4xl sm:text-5xl">Discover quizzes</h1>
        <p className="text-ward-muted">Find practice shared by other nursing and medical students.</p>
        <form action="/discover" method="get"
          className="mb-6 grid items-end gap-3 rounded-lg border border-ward-line bg-card p-4
            sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]">
          {filters.period === 'month' && <input type="hidden" name="period" value="month" />}
          <label className="grid gap-1 font-semibold">
            Search quizzes
            <Input name="q" defaultValue={filters.q} maxLength={160} className="min-h-11"
              placeholder="Title, description, or tags" />
          </label>
          <label className="grid gap-1 font-semibold">
            Difficulty
            <NativeSelect name="difficulty" defaultValue={filters.difficulty} className="min-h-11">
              <NativeSelectOption value="">All difficulties</NativeSelectOption>
              <NativeSelectOption value="easy">Easy</NativeSelectOption>
              <NativeSelectOption value="medium">Medium</NativeSelectOption>
              <NativeSelectOption value="hard">Hard</NativeSelectOption>
            </NativeSelect>
          </label>
          <label className="grid gap-1 font-semibold">
            Topic
            <Input name="topic" defaultValue={filters.topic} maxLength={80} className="min-h-11"
              placeholder="Any topic" />
          </label>
          <Button className="min-h-11">Search</Button>
        </form>
        {showFeatured && (
          <FeaturedQuizzes filters={filters}
            quizzes={!featuredResponse?.error && featured.success ? featured.data : null} />
        )}
        {hasError ? (
          <div role="alert">
            <p>{parsed.success ? 'Could not load quizzes. Please try again.'
              : 'Check your search filters and try again.'}</p>
            <Link href="/discover" className="toplink">Reset search</Link>
          </div>
        ) : results.success && (
          <>
            <p role="status" className="text-sm text-ward-muted">
              {results.data.total} {results.data.total === 1 ? 'quiz' : 'quizzes'} found
            </p>
            {!results.data.items.length && (
              <Card><CardContent>
                <h2 className="text-2xl">No quizzes found</h2>
                <p>Try another search or clear your filters.</p>
                <Link href="/discover" className="toplink">Clear filters</Link>
              </CardContent></Card>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.data.items.map(quiz => (
                <Card key={quiz.id} className="min-w-0">
                  <CardContent className="flex h-full flex-col">
                    <div className="mb-3 flex flex-wrap gap-2">
                      <Badge variant="secondary" className="capitalize">{quiz.difficulty}</Badge>
                      <Badge variant="outline">{quiz.questionCount} questions</Badge>
                    </div>
                    <h2 className="wrap-anywhere text-2xl">
                      <Link href={publicQuizUrl(quiz.id)} prefetch={false}
                        className="underline-offset-4 hover:underline">{quiz.title}</Link>
                    </h2>
                    <p className="wrap-anywhere text-sm text-ward-muted">By {quiz.displayName}</p>
                    {quiz.description && <p className="line-clamp-3 wrap-anywhere">{quiz.description}</p>}
                    {quiz.topic && <p className="wrap-anywhere text-sm">{quiz.topic}</p>}
                    <Button asChild variant="outline" className="mt-auto min-h-11">
                      <Link href={publicQuizUrl(quiz.id)} prefetch={false}>View quiz</Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
            <nav aria-label="Search result pages" className="mt-6 flex items-center gap-3">
              {filters.page > 1 && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link href={discoveryUrl(filters, filters.page - 1)}>Previous</Link>
                </Button>
              )}
              {results.data.total > 12 && <span>Page {filters.page}</span>}
              {filters.page * 12 < results.data.total && (
                <Button asChild variant="outline" className="min-h-11">
                  <Link href={discoveryUrl(filters, filters.page + 1)}>Next</Link>
                </Button>
              )}
            </nav>
          </>
        )}
      </main>
    </>
  );
}
