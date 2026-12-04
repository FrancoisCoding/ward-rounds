import { accountSession } from '@/lib/server/account-session';
import { type ReactNode } from 'react';
import { readPageSession } from '@/lib/server/page-session';
import { ApplicationShell } from '@/app/components/application-shell';
import { StudyProvider } from '@/app/components/study-provider';
import { SiteHeader } from '@/app/components/site-header';

/** Share navigation and course data while keeping every page/API ownership check intact. */
export default async function StudyLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await readPageSession();
  const moderator = user && supabase ? await supabase.rpc('is_quiz_moderator') : null;
  return (
    <StudyProvider key={user?.id ?? 'signed-out'}>
      {user?.email ? (
        <ApplicationShell
          account={{ ...accountSession(user, Boolean(supabase)), email: user.email }}
          isModerator={moderator?.data === true}
        >
          {children}
        </ApplicationShell>
      ) : (
        <>
          <SiteHeader current="study" />
          {children}
        </>
      )}
    </StudyProvider>
  );
}
