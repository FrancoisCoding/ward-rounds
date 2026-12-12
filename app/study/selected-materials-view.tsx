import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { studyUrl } from '@/lib/study-navigation';

interface ISelectedMaterial {
  id: string;
  title: string;
}

/** Share the material-summary layout without fetching or editing any sources. */
export function SelectedMaterialsFrame({
  action,
  children,
}: {
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Selected materials"
      className="min-w-0 rounded-xl border-2 border-line-soft bg-background p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 text-base">Selected materials</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Present confirmed source titles and eligibility guidance with no generation controller. */
export function SelectedMaterialsSummary({
  setId,
  selected,
  hasSources,
  hasWarning,
}: {
  setId: string;
  selected: ISelectedMaterial[];
  hasSources: boolean;
  hasWarning: boolean;
}) {
  return (
    <>
      <p className="mb-2 mt-3 text-sm text-muted-foreground">
        {selected.length} selected for the next generation
      </p>
      {selected.length > 0 ? (
        <ul className="m-0 grid list-disc gap-1 pl-5 text-sm">
          {selected.map((source) => (
            <li key={source.id} className="[overflow-wrap:anywhere]">
              {source.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm">Choose materials before generating.</p>
      )}
      {!hasSources && (
        <Button asChild variant="link" className="min-h-11 px-0">
          <Link href={studyUrl('materials', setId)}>Add study material</Link>
        </Button>
      )}
      {hasWarning && (
        <p className="mb-0 text-sm text-muted-foreground">
          Select up to 24 materials, including at least one with extracted text.
        </p>
      )}
    </>
  );
}
