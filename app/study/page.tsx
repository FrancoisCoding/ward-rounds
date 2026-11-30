import { SiteHeader } from '@/app/components/site-header';
import StudyWorkspace from './workspace';

export const metadata = { title: 'Study library | Ward Rounds' };

export default async function StudyPage({ searchParams }: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const { auth } = await searchParams;
  return (
    <>
      <SiteHeader current="study" />
      <main id="main" className="library-shell">
        <StudyWorkspace hasGoogleError={auth === 'google_failed'} />
      </main>
    </>
  );
}
