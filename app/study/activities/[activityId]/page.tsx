import { redirect, notFound } from 'next/navigation';
import { z } from 'zod';
import { SiteHeader } from '@/app/components/site-header';
import { ActivityProvider } from '@/app/components/activity-provider';
import { createSupabase } from '@/lib/server/supabase';
import { privateMetadata } from '@/app/site-metadata';
import { ActivityWorkspace } from './workspace';

export const metadata = privateMetadata(
  'Study activity',
  'Complete a private patient scenario or review your vocabulary cards.',
);

/** Resume private scenario attempts or vocabulary work without exposing source metadata. */
export default async function ActivityPage({
  params,
}: {
  params: Promise<{ activityId: string }>;
}) {
  const { activityId } = await params;
  if (!z.uuid().safeParse(activityId).success) notFound();
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');
  return (
    <>
      <SiteHeader current="study" />
      <main
        id="main"
        className="mx-auto max-w-5xl wrap-anywhere px-4 py-8 sm:px-6 [&_[data-slot=button]]:min-h-11 [&_select]:min-h-11 [&_input:not([type=checkbox]):not([type=radio])]:min-h-11"
      >
        <ActivityProvider>
          <ActivityWorkspace id={activityId} />
        </ActivityProvider>
      </main>
    </>
  );
}
