import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { inspectSourceText } from '@/lib/source-text';
import { studyUrl } from '@/lib/study-navigation';
import type { ISourceSection, IStudySource } from '@/lib/study-contract';

interface ISourceReviewViewProps {
  setId: string;
  title: string;
  kind: IStudySource['kind'];
  hasOriginal: boolean;
  selected: ISourceSection;
  url?: string;
  previous?: number;
  next?: number;
  diagrams?: ReactNode;
}

/** Present an owned source without fetching files, diagrams, or private section data. */
export function SourceReviewView({
  setId,
  title,
  kind,
  hasOriginal,
  selected,
  url,
  previous,
  next,
  diagrams,
}: ISourceReviewViewProps) {
  const extracted = inspectSourceText(selected.body ?? '');
  const isUnreadable = selected.status === 'unreadable' || extracted.quality === 'unreadable';
  return (
    <div>
      <Link href={studyUrl('materials', setId)} className="toplink">
        Study library
      </Link>
      <h1 className="break-words">{title}</h1>
      <Card>
        <CardHeader>
          <h2 className="m-0 text-2xl">{selected.label}</h2>
        </CardHeader>
        <CardContent className="grid gap-4">
          {url && kind === 'image' && (
            <a href={url} target="_blank" rel="noreferrer" aria-label="Open image at full size">
              <Image
                src={url}
                unoptimized
                width={1000}
                height={750}
                className="h-auto max-h-[65vh] w-full rounded-lg object-contain"
                alt={title}
              />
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
          {!selected.body && kind !== 'image' && <p>No extracted text for this section.</p>}
          {url && kind === 'pdf' && (
            <Button asChild variant="outline" className="min-h-11 justify-self-start">
              <a href={url + '#page=' + selected.position} target="_blank" rel="noreferrer">
                Open original PDF at this page
              </a>
            </Button>
          )}
          {diagrams}
          {url && kind === 'pptx' && (
            <Button asChild variant="outline" className="min-h-11 justify-self-start">
              <a href={url}>Download original</a>
            </Button>
          )}
          {url && kind === 'image' && (
            <p className="m-0 text-sm text-muted-foreground">
              Open the image to inspect it at full size.
            </p>
          )}
          {hasOriginal && !url && <p role="status">Original file is unavailable.</p>}
          <nav aria-label="Source sections" className="flex flex-wrap justify-between gap-2">
            {previous !== undefined && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href={'?position=' + previous}>Previous section</Link>
              </Button>
            )}
            {next !== undefined && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href={'?position=' + next}>Next section</Link>
              </Button>
            )}
          </nav>
        </CardContent>
      </Card>
    </div>
  );
}
