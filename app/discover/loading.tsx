import { Skeleton } from '@/app/components/ui/skeleton';

export default function LoadingDiscovery() {
  return (
    <main id="main" aria-label="Loading quizzes" aria-busy="true"
      className="mx-auto grid max-w-6xl gap-4 px-4 py-8">
      <p role="status">Loading quizzes…</p>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-32 w-full" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map(item => <Skeleton key={item} className="h-56 w-full" />)}
      </div>
    </main>
  );
}
