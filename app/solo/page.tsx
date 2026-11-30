import Link from 'next/link';
import { z } from 'zod';
import WardWorkspace from './workspace';
import { SiteHeader } from '@/app/components/site-header';
import { Button } from '@/app/components/ui/button';

export const metadata = { title: 'Solo wards | Ward Rounds' };

export default async function SoloPage({ searchParams }: {
  searchParams: Promise<{ quizId?: string | string[]; attempt?: string | string[] }>;
}) {
  const { quizId, attempt } = await searchParams;
  const quiz = z.uuid().safeParse(quizId);
  const saved = z.uuid().nullish().safeParse(attempt);
  return (
    <>
      <SiteHeader />
      <main id="main" className="practice">
        {quiz.success && saved.success ? (
          <WardWorkspace quizId={quiz.data} attemptId={saved.data ?? null} />
        ) : (
          <>
            <h1>Open a quiz</h1>
            <p>Choose a quiz from your study library to start or resume solo play.</p>
            <Button asChild className="min-h-11"><Link href="/study">Study library</Link></Button>
          </>
        )}
      </main>
    </>
  );
}
