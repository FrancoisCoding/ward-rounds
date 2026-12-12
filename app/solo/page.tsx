import Link from 'next/link';
import { privateMetadata } from '@/app/site-metadata';
import { z } from 'zod';
import WardWorkspace from './workspace';
import { QuizFocusProvider } from '@/app/components/quiz-focus';
import { soloUrl } from '@/lib/solo-url';
import { SiteHeader } from '@/app/components/site-header';
import { Button } from '@/app/components/ui/button';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ quizId?: string | string[]; attempt?: string | string[] }>;
}) {
  const { quizId, attempt } = await searchParams;
  return z.uuid().safeParse(quizId).success && z.uuid().safeParse(attempt).success
    ? privateMetadata('Saved ward attempt', 'Resume a ward and review your saved feedback.')
    : privateMetadata('Solo wards', 'Choose a ward, retry a round, and review solo progress.');
}

export default async function SoloPage({
  searchParams,
}: {
  searchParams: Promise<{ quizId?: string | string[]; attempt?: string | string[] }>;
}) {
  const { quizId, attempt } = await searchParams;
  const quiz = z.uuid().safeParse(quizId);
  const saved = z.uuid().nullish().safeParse(attempt);
  if (quiz.success && saved.success)
    return (
      <QuizFocusProvider
        initialFocused={Boolean(saved.data)}
        exitHref={soloUrl(quiz.data)}
        exitLabel="Exit ward"
      >
        <main id="main" className="practice practice-wide dot-grid">
          <WardWorkspace quizId={quiz.data} attemptId={saved.data ?? null} />
        </main>
      </QuizFocusProvider>
    );
  return (
    <>
      <SiteHeader />
      <main id="main" className="practice">
        <>
          <h1>Open a quiz</h1>
          <p>Choose a quiz from your study library to start or resume solo play.</p>
          <Button asChild className="min-h-11">
            <Link href="/study">Study library</Link>
          </Button>
        </>
      </main>
    </>
  );
}
