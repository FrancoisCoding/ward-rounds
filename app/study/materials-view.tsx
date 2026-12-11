import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown, FileImage, FileText, Layers3, NotebookPen, Presentation } from 'lucide-react';
import { StudyNumber } from '@/app/components/study-number';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { hasReadableSourceText, type IStudySource } from '@/lib/study-contract';

const sourceTypes = {
  pptx: { label: 'Slides', Icon: Presentation, tone: 'bg-background text-muted-foreground' },
  pdf: { label: 'PDF', Icon: FileText, tone: 'bg-background text-muted-foreground' },
  text: { label: 'Notes', Icon: NotebookPen, tone: 'bg-ward-mint text-primary' },
  image: { label: 'Image', Icon: FileImage, tone: 'bg-background text-muted-foreground' },
};

/** Present material counts using the same geometry in live and captured layouts. */
export function StudySetOverview({ sources }: { sources: IStudySource[] }) {
  const metrics = [
    { label: 'Materials', total: sources.length },
    { label: 'Selected', total: sources.filter((source) => source.is_selected).length },
    {
      label: 'Readable sections',
      total: sources.reduce(
        (sum, source) => sum + source.study_source_sections.filter(hasReadableSourceText).length,
        0,
      ),
    },
  ];
  return (
    <ul aria-label="Study set overview" className="study-metrics">
      {metrics.map(({ label, total }) => (
        <li key={label}>
          <span>{label}</span>
          <strong>
            <StudyNumber value={total} />
          </strong>
        </li>
      ))}
    </ul>
  );
}

/** Keep the source summary identical during real use and synthetic layout capture. */
export function MaterialSelectionCount({ count }: { count: number }) {
  return (
    <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
      <span className="font-semibold text-primary">{count} selected for quiz generation</span>
    </p>
  );
}

/** Present the materials panel without mounting uploads, selections, or editors. */
export function MaterialsFrame({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Card role="region" aria-labelledby="materials-heading" className="min-w-0 gap-4">
      <CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-ward-mint text-primary">
            <Layers3 aria-hidden="true" />
          </span>
          <h2 className="m-0 text-xl" id="materials-heading">
            Study materials
          </h2>
        </div>
        {action}
      </CardHeader>
      <CardContent className="grid gap-3 px-4 sm:px-6">{children}</CardContent>
    </Card>
  );
}

interface IMaterialRowProps {
  source: IStudySource;
  isSelectionDisabled: boolean;
  onSelectionChange: (id: string, isSelected: boolean) => void;
  actions: ReactNode;
  editor?: ReactNode;
}

/** Present a real source row while its controller owns selection, rename, and replacement. */
export function MaterialRow({
  source,
  isSelectionDisabled,
  onSelectionChange,
  actions,
  editor,
}: IMaterialRowProps) {
  const { Icon, label, tone } = sourceTypes[source.kind];
  const sectionCount = source.study_source_sections.length;
  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={source.is_selected}
            disabled={isSelectionDisabled}
            className="size-4 shrink-0 accent-ward-teal"
            onChange={() => {
              onSelectionChange(source.id, !source.is_selected);
            }}
          />
          <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
            <Icon aria-hidden="true" className="size-[18px]" />
          </span>
          <span className="min-w-0 text-sm font-bold [overflow-wrap:anywhere]">{source.title}</span>
        </label>
        <Badge variant="secondary" className={`mt-3 ${tone}`}>
          {label}
        </Badge>
      </div>
      <div className="ml-6 flex flex-wrap items-start justify-between gap-x-1">
        <details className="library-disclosure min-w-0 text-sm text-muted-foreground">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1">
            <ChevronDown aria-hidden="true" className="size-4" />
            <span>
              {sectionCount} source {sectionCount === 1 ? 'section' : 'sections'}
            </span>
          </summary>
          <Link
            prefetch={false}
            href={'/study/sources/' + source.id}
            className="toplink text-primary"
          >
            Open source
          </Link>
          <ul className="mt-0 list-disc pl-5">
            {source.study_source_sections
              .toSorted((a, b) => a.position - b.position)
              .map((section) => (
                <li key={section.position}>
                  {section.label} ·{' '}
                  {hasReadableSourceText(section)
                    ? 'Text extracted'
                    : section.status === 'unreadable'
                      ? 'Could not read'
                      : 'No extracted text'}
                </li>
              ))}
          </ul>
        </details>
        {actions}
      </div>
      {editor}
    </li>
  );
}
