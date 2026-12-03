import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { z } from 'zod';
import { SiteHeader } from '@/app/components/site-header';
import { ActivityProvider } from '@/app/components/activity-provider';
import { createSupabase } from '@/lib/server/supabase';
import { privateMetadata } from '@/app/site-metadata';
import { ActivityLibrary } from './workspace';

export const metadata = privateMetadata(
  'Patient scenarios and vocabulary',
  'Practice linked patient cases and review source-grounded vocabulary.',
);

/** Open the private study activity library for a selected course. */
export default async function ActivitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ kind?: string }>;
}) {
  const { setId } = await params;
  const { kind } = await searchParams;
  if (!z.uuid().safeParse(setId).success) notFound();
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');
  return (
    <>
      <SiteHeader current="study" />
      <main
        id="main"
        className="mx-auto max-w-5xl wrap-anywhere px-4 py-8 sm:px-6 [&_[data-slot=button]]:min-h-11 [&_select]:min-h-11 [&_input:not([type=checkbox]):not([type=radio])]:min-h-11"
      >
        <Link href={'/study?setId=' + setId} className="toplink">
          Back to study library
        </Link>
        <ActivityProvider>
          <ActivityLibrary
            setId={setId}
            initialKind={kind === 'vocabulary' ? 'vocabulary' : 'scenario'}
          />
        </ActivityProvider>
      </main>
    </>
  );
}
