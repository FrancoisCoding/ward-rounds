import { accountSession } from '@/lib/server/account-session';
import type { ReactNode } from 'react';
import { ApplicationShell } from '@/app/components/application-shell';
import { SiteHeader } from '@/app/components/site-header';
import { StudyProvider } from '@/app/components/study-provider';
import { readPageSession } from '@/lib/server/page-session';

/** Keep public discovery available while retaining signed-in study navigation. */
export default async function DiscoveryLayout({ children }: { children: ReactNode }) {
  const { supabase, user } = await readPageSession();
  if (!user?.email)
    return (
      <>
        <SiteHeader current="discover" />
        {children}
      </>
    );
  const moderator = supabase ? await supabase.rpc('is_quiz_moderator') : null;
  return (
    <StudyProvider key={user.id}>
      <ApplicationShell
          account={{ ...accountSession(user, Boolean(supabase)), email: user.email }}
          isModerator={moderator?.data === true}
        >
        {children}
      </ApplicationShell>
    </StudyProvider>
  );
}
