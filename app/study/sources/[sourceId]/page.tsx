import { Suspense } from 'react';
import { CapturedSourceLoading } from '@/app/components/loading/captured-source';
import { SourceReviewView } from './source-review-view';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { StudyScope } from '@/app/components/application-shell';
import { createSupabase } from '@/lib/server/supabase';
import { STUDY_MATERIALS_BUCKET } from '@/lib/study-contract';

import { SlideDiagrams } from './slide-diagrams';

import { privateMetadata } from '@/app/site-metadata';

export const metadata = privateMetadata(
  'Source review',
  'Review a study source and its referenced pages, slides, or notes.',
);

export default async function SourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ sourceId: string }>;
  searchParams: Promise<{ position?: string; visual?: string }>;
}) {
  const { sourceId } = await params;
  const { position, visual } = await searchParams;
  if (!z.uuid().safeParse(sourceId).success) notFound();
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');
  return (
    <Suspense
      key={sourceId + ':' + position + ':' + visual}
      fallback={
        <main id="main" className="practice">
          <CapturedSourceLoading label="Loading source" />
        </main>
      }
    >
      <SourceContent supabase={supabase} sourceId={sourceId} position={position} visual={visual} />
    </Suspense>
  );
}

async function SourceContent({
  supabase,
  sourceId,
  position,
  visual,
}: {
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabase>>>;
  sourceId: string;
  position?: string;
  visual?: string;
}) {
  const { data: source, error } = await supabase
    .from('study_sources')
    .select('study_set_id,title,kind,object_path,study_source_sections(position,label,body,status)')
    .eq('id', sourceId)
    .order('position', { referencedTable: 'study_source_sections' })
    .maybeSingle();
  if (error) throw new Error('Could not load the source.');
  if (!source) notFound();
  const sections = source.study_source_sections;
  const selected = position
    ? sections.find((section) => String(section.position) === position)
    : sections[0];
  if (!selected) notFound();
  const index = sections.indexOf(selected);
  const original = source.object_path
    ? await supabase.storage
        .from(STUDY_MATERIALS_BUCKET)
        .createSignedUrl(
          source.object_path,
          300,
          source.kind === 'pptx' ? { download: true } : undefined,
        )
    : null;
  const url = original?.data?.signedUrl;

  return (
    <>
      <StudyScope setId={source.study_set_id} view="materials" />
      <main id="main" className="practice">
        <SourceReviewView
          setId={source.study_set_id}
          title={source.title}
          kind={source.kind}
          hasOriginal={Boolean(source.object_path)}
          selected={selected}
          url={url}
          previous={sections[index - 1]?.position}
          next={sections[index + 1]?.position}
          diagrams={
            source.kind === 'pptx' && source.object_path ? (
              <SlideDiagrams
                sourceId={sourceId}
                key={sourceId + ':' + selected.position}
                position={selected.position}
                initiallyOpen={visual === '1'}
              />
            ) : undefined
          }
        />
      </main>
    </>
  );
}
