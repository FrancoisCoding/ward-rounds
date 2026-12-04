import { inspectSourceText } from '@/lib/source-text';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { StudyScope } from '@/app/components/application-shell';
import { studyUrl } from '@/lib/study-navigation';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { createSupabase } from '@/lib/server/supabase';
import { STUDY_MATERIALS_BUCKET } from '@/lib/study-contract';

import { SlideDiagrams } from './slide-diagrams';

import { privateMetadata } from '@/app/site-metadata';

export const metadata = privateMetadata('Source review',
  'Review a study source and its referenced pages, slides, or notes.');

export default async function SourcePage({ params, searchParams }: {
  params: Promise<{ sourceId: string }>;
  searchParams: Promise<{ position?: string; visual?: string }>;
}) {
  const { sourceId } = await params;
  const { position, visual } = await searchParams;
  if (!z.uuid().safeParse(sourceId).success) notFound();
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');
  const { data: source, error } = await supabase.from('study_sources')
    .select('study_set_id,title,kind,object_path,study_source_sections(position,label,body,status)')
    .eq('id', sourceId).order('position', { referencedTable: 'study_source_sections' })
    .maybeSingle();
  if (error) throw new Error('Could not load the source.');
  if (!source) notFound();
  const sections = source.study_source_sections;
  const selected = position ? sections.find(section => String(section.position) === position)
    : sections[0];
  if (!selected) notFound();
  const extracted = inspectSourceText(selected.body ?? '');
  const isUnreadable = selected.status === 'unreadable' || extracted.quality === 'unreadable';
  const index = sections.indexOf(selected);
  const original = source.object_path ? await supabase.storage.from(STUDY_MATERIALS_BUCKET)
    .createSignedUrl(source.object_path, 300, source.kind === 'pptx' ? { download: true } : undefined)
    : null;
  const url = original?.data?.signedUrl;

  return (
    <>
      <StudyScope setId={source.study_set_id} view="materials" />
      <main id="main" className="practice">
        <Link href={studyUrl('materials', source.study_set_id)} className="toplink">Study library</Link>
        <h1 className="break-words">{source.title}</h1>
        <Card>
          <CardHeader>
            <h2 className="m-0 text-2xl">{selected.label}</h2>
          </CardHeader>
          <CardContent className="grid gap-4">
            {url && source.kind === 'image' && (
              <a href={url} target="_blank" rel="noreferrer" aria-label="Open image at full size">
                <Image src={url} unoptimized width={1000} height={750}
                  className="h-auto max-h-[65vh] w-full rounded-lg object-contain"
                  alt={source.title} />
              </a>
            )}
            {selected.body && !isUnreadable && (
              <p className="m-0 whitespace-pre-wrap break-words">{extracted.text}</p>
            )}
            {isUnreadable && (
              <p role="status" className="m-0 text-sm text-muted-foreground">
                Text needs review. This section is excluded from new quiz and vocabulary generation.
                Check the original or add a readable transcript as notes.
              </p>
            )}
            {extracted.quality === 'recovered' && !isUnreadable && (
              <p className="m-0 text-sm text-muted-foreground">
                Encoding artifacts repaired for display. Stored material is unchanged.
              </p>
            )}
            {selected.body && (isUnreadable || extracted.quality === 'recovered') && (
              <details className="rounded-lg border border-border p-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary">
                  Show stored extracted text
                </summary>
                <p className="m-0 whitespace-pre-wrap wrap-anywhere">{selected.body}</p>
              </details>
            )}
            {!selected.body && source.kind !== 'image' && <p>No extracted text for this section.</p>}
            {url && source.kind === 'pdf' && (
              <Button asChild variant="outline" className="min-h-11 justify-self-start">
                <a href={url + '#page=' + selected.position} target="_blank" rel="noreferrer">
                  Open original PDF at this page
                </a>
              </Button>
            )}
            {source.kind === 'pptx' && source.object_path && (
              <SlideDiagrams sourceId={sourceId} key={sourceId + ':' + selected.position}
                position={selected.position} initiallyOpen={visual === '1'} />
            )}
            {url && source.kind === 'pptx' && (
              <Button asChild variant="outline" className="min-h-11 justify-self-start">
                <a href={url}>Download original</a>
              </Button>
            )}
            {url && source.kind === 'image' && (
              <p className="m-0 text-sm text-muted-foreground">
                Open the image to inspect it at full size.
              </p>
            )}
            {source.object_path && !url && <p role="status">Original file is unavailable.</p>}
            <nav aria-label="Source sections" className="flex flex-wrap justify-between gap-2">
              {sections[index - 1] && <Button asChild variant="outline" className="min-h-11">
                <Link href={'?position=' + sections[index - 1].position}>Previous section</Link>
              </Button>}
              {sections[index + 1] && <Button asChild variant="outline" className="min-h-11">
                <Link href={'?position=' + sections[index + 1].position}>Next section</Link>
              </Button>}
            </nav>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
