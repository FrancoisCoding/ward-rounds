import { z } from 'zod';
import { SiteHeader } from '@/app/components/site-header';
import StudyWorkspace from './workspace';

export const metadata = { title: 'Study library | Ward Rounds' };

export default async function StudyPage({ searchParams }: {
  searchParams: Promise<{ auth?: string; setId?: string }>;
}) {
  const { auth, setId } = await searchParams;
  return (
    <>
      <SiteHeader current="study" />
      <main id="main" className="library-shell">
        <StudyWorkspace hasGoogleError={auth === 'google_failed'}
          initialSetId={z.uuid().safeParse(setId).data} />
      </main>
    </>
  );
}
