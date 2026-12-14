import { Suspense } from 'react';
import { CapturedDiscoveryLoading } from '@/app/components/loading/captured-discovery';
import { DiscoveryView, discoveryPageClassName } from './discovery-view';
import {
  discoveryFiltersSchema,
  discoveryResultsSchema,
  featuredQuizzesSchema,
  discoveryUrl,
  type TDiscoveryFilters,
} from '@/lib/quiz-discovery';
import type { createSupabase } from '@/lib/server/supabase';
import { readPageSession } from '@/lib/server/page-session';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Discover practice quizzes',
  alternates: { canonical: '/discover' },
  description: 'Find nursing and medical practice quizzes shared by students.',
};

export default async function DiscoveryPage({ searchParams }: PageProps<'/discover'>) {
  const parsed = discoveryFiltersSchema.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : discoveryFiltersSchema.parse({});
  const { supabase, user } = await readPageSession();
  const showFeatured =
    parsed.success && !filters.q && !filters.difficulty && !filters.topic && filters.page === 1;
  return (
    <main className={discoveryPageClassName} id="main">
      <Suspense
        key={discoveryUrl(filters, filters.page)}
        fallback={
          <CapturedDiscoveryLoading
            showFeatured={showFeatured}
            isGuest={!user?.email}
            label="Loading quizzes"
          />
        }
      >
        <DiscoveryContent
          supabase={supabase}
          filters={filters}
          showFeatured={showFeatured}
          isValid={parsed.success}
        />
      </Suspense>
    </main>
  );
}

async function DiscoveryContent({
  supabase,
  filters,
  showFeatured,
  isValid,
}: {
  supabase: Awaited<ReturnType<typeof createSupabase>>;
  filters: TDiscoveryFilters;
  showFeatured: boolean;
  isValid: boolean;
}) {
  const [response, featuredResponse] = await Promise.all([
    isValid && supabase
      ? supabase.rpc('search_public_quizzes', {
          search_text: filters.q,
          difficulty_filter: filters.difficulty,
          topic_filter: filters.topic,
          page_number: filters.page,
        })
      : null,
    showFeatured && supabase
      ? supabase.rpc('read_featured_quizzes', {
          window_days: filters.period === 'month' ? 30 : 7,
        })
      : null,
  ]);
  const featured = featuredQuizzesSchema.safeParse(featuredResponse?.data);
  const results = discoveryResultsSchema.safeParse(response?.data);
  const hasError = !isValid || !results.success || Boolean(response?.error);

  return (
    <DiscoveryView
      filters={filters}
      showFeatured={showFeatured}
      featured={!featuredResponse?.error && featured.success ? featured.data : null}
      results={results.success ? results.data : null}
      errorMessage={
        hasError
          ? isValid
            ? 'Could not load quizzes. Please try again.'
            : 'Check your search filters and try again.'
          : undefined
      }
    />
  );
}
