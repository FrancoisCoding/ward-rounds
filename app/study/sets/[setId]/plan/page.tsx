import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { SiteHeader } from '@/app/components/site-header';
import { StudyPlan } from './workspace';

import { privateMetadata } from '@/app/site-metadata';

export const metadata = privateMetadata('Study plan',
  'Review recent learning progress and organize upcoming practice.');

export default async function PlanPage({ params }: { params: Promise<{ setId: string }> }) {
  const { setId } = await params;
  if (!z.uuid().safeParse(setId).success) notFound();
  return (
    <>
      <SiteHeader current="study" />
      <main id="main" className="practice">
        <Link href={'/study?setId=' + setId} className="toplink">Study library</Link>
        <h1>Progress &amp; study plan</h1>
        <StudyPlan setId={setId} />
      </main>
    </>
  );
}
