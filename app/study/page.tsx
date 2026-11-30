import { Activity } from 'lucide-react';
import Link from 'next/link';
import StudyWorkspace from './workspace';

export const metadata = { title: 'Study library | Ward Rounds' };

export default async function StudyPage({ searchParams }: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const { auth } = await searchParams;
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/sample">Sample ward</Link>
      </header>
      <main id="main" className="home">
        <StudyWorkspace hasGoogleError={auth === 'google_failed'} />
      </main>
    </>
  );
}
