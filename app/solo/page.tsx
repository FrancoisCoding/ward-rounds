import { Activity } from 'lucide-react';
import Link from 'next/link';
import { z } from 'zod';
import WardWorkspace from './workspace';

export const metadata = { title: 'Solo wards | Ward Rounds' };

export default async function SoloPage({ searchParams }: {
  searchParams: Promise<{ quizId?: string | string[]; attempt?: string | string[] }>;
}) {
  const { quizId, attempt } = await searchParams;
  const quiz = z.uuid().safeParse(quizId);
  const saved = z.uuid().nullish().safeParse(attempt);
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/study">Study library</Link>
      </header>
      <main id="main" className="practice">
        {quiz.success && saved.success ? (
          <WardWorkspace quizId={quiz.data} attemptId={saved.data ?? null} />
        ) : (
          <>
            <h1>Open a quiz</h1>
            <p>Choose a quiz from your study library to start or resume solo play.</p>
            <Link href="/study" className="primary">Study library</Link>
          </>
        )}
      </main>
    </>
  );
}
