import Link from 'next/link';
import { z } from 'zod';
import { privateMetadata } from '@/app/site-metadata';
import { createSupabase } from '@/lib/server/supabase';
import { SiteHeader } from '@/app/components/site-header';
import StudyWorkspace from './workspace';

export async function generateMetadata() {
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  return user
    ? privateMetadata('Study library', 'Manage course sources and create practice quizzes.')
    : privateMetadata('Sign in', 'Sign in to save study materials, practice wards, and results.');
}

export default async function StudyPage({ searchParams }: {
  searchParams: Promise<{ auth?: string; setId?: string }>;
}) {
  const { auth, setId } = await searchParams;
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  const moderator = user && supabase ? await supabase.rpc('is_quiz_moderator') : null;
  return (
    <>
      <SiteHeader current="study" />
      <main id="main" className="library-shell">
        {moderator?.data === true && (
          <Link href="/moderation" className="toplink">Moderation queue</Link>
        )}
        <StudyWorkspace hasGoogleError={auth === 'google_failed'}
          initialSetId={z.uuid().safeParse(setId).data} />
      </main>
    </>
  );
}
