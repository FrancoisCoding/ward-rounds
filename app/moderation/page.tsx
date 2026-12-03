import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { SiteHeader } from '@/app/components/site-header';
import { privateMetadata } from '@/app/site-metadata';
import { createSupabase } from '@/lib/server/supabase';
import { ModerationQueue } from './queue';

export const dynamic = 'force-dynamic';

export const metadata = privateMetadata('Moderation', 'Review private content reports and moderation actions.');

export default async function ModerationPage() {
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');
  const permission = await supabase.rpc('is_quiz_moderator');
  if (permission.error || permission.data !== true) notFound();
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link href="/study" className="toplink">Back to library</Link>
        <h1 className="text-4xl">Moderation</h1>
        <p className="text-ward-muted">Privacy and private-material reports appear first.</p>
        <ModerationQueue />
      </main>
    </>
  );
}
