import { Activity } from 'lucide-react';
import Link from 'next/link';
import WardWorkspace from './workspace';

export const metadata = { title: 'Play wards | Ward Rounds' };

export default async function PlayPage({ params, searchParams }: {
  params: Promise<{ quizId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const [{ quizId }, { attempt }] = await Promise.all([params, searchParams]);
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/study">Study library</Link>
      </header>
      <main id="main" className="practice">
        <WardWorkspace quizId={quizId} attemptId={typeof attempt === 'string' ? attempt : null} />
      </main>
    </>
  );
}
