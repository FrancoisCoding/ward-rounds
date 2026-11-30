import { Activity } from 'lucide-react';
import Link from 'next/link';
import StudyWorkspace from './workspace';

export const metadata = { title: 'Study library | Ward Rounds' };

export default function StudyPage() {
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/sample">Sample ward</Link>
      </header>
      <main id="main" className="home">
        <StudyWorkspace />
      </main>
    </>
  );
}
