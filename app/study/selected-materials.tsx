'use client';

import { hasReadableSourceText } from '@/lib/study-contract';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { ActionDialog } from '@/app/components/ui/dialog';
import { Skeleton } from '@/app/components/ui/skeleton';
import { studyUrl } from '@/lib/study-navigation';
import { useStudyMaterials } from './use-study-materials';

interface ISelectedMaterialsProps {
  setId: string;
  isDisabled?: boolean;
}

/** Show confirmed generation inputs and edit the same source selection used by Materials. */
export function SelectedMaterials({ setId, isDisabled = false }: ISelectedMaterialsProps) {
  const [isOpen, setOpen] = useState(false);
  const materials = useStudyMaterials(setId);
  const {
    sources,
    selected,
    isSelectionPending,
    selectionError,
    pendingSelection,
    failedSelection,
  } = materials;
  const failedTitle = sources.data?.study_sources.find(
    (source) => source.id === failedSelection?.id,
  )?.title;
  return (
    <section
      aria-label="Selected materials"
      className="min-w-0 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 text-base">Selected materials</h3>
        <ActionDialog
          title="Change materials"
          trigger="Change materials"
          description="Changes are saved for future generations. Running jobs keep their original materials."
          closeLabel="Close material selection"
          isOpen={isOpen}
          onOpenChange={setOpen}
        >
          <fieldset
            disabled={
              isDisabled ||
              materials.isGenerationSubmitting ||
              isSelectionPending ||
              sources.isFetching
            }
            className="m-0 grid min-w-0 gap-1 border-0 p-0"
          >
            <legend className="sr-only">Materials for generation</legend>
            {sources.data?.study_sources.map((source) => (
              <label
                key={source.id}
                className="flex min-h-11 min-w-0 items-start gap-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={
                    pendingSelection?.id === source.id
                      ? pendingSelection.is_selected
                      : source.is_selected
                  }
                  onChange={(event) => materials.handleSelection(source.id, event.target.checked)}
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {source.title}
                  {!source.study_source_sections.some(hasReadableSourceText) && (
                    <span className="block text-xs text-muted-foreground">
                      No readable extracted text; add notes to include this material.
                    </span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
          {sources.isPending && (
            <Skeleton className="h-24" role="status" aria-label="Loading materials" />
          )}
          {sources.isError && (
            <p role="alert" className="text-sm text-destructive">
              {sources.error.message}
            </p>
          )}
          {selectionError && (
            <div>
              <p role="alert" className="text-sm text-destructive">
                {selectionError.message}
              </p>
              <Button variant="outline" onClick={materials.handleRetrySelection}>
                Retry selection
              </Button>
            </div>
          )}
          <Button variant="outline" className="mt-3 min-h-11" onClick={() => setOpen(false)}>
            Done
          </Button>
        </ActionDialog>
      </div>
      {sources.isPending && (
        <div role="status" aria-label="Loading selected materials" className="mt-3 grid gap-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      )}
      {sources.isError && (
        <div role="alert" className="mt-2 text-sm text-destructive">
          <p>{sources.error.message}</p>
          <Button variant="outline" onClick={() => sources.refetch()}>
            Reload materials
          </Button>
        </div>
      )}
      {sources.data && (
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
          {!sources.data.study_sources.length && (
            <Button asChild variant="link" className="min-h-11 px-0">
              <Link href={studyUrl('materials', setId)}>Add study material</Link>
            </Button>
          )}
          {selected.length > 0 && (!materials.selectedTextCount || selected.length > 24) && (
            <p className="mb-0 text-sm text-muted-foreground">
              Select up to 24 materials, including at least one with extracted text.
            </p>
          )}
        </>
      )}
      {materials.isGenerationSubmitting && (
        <p role="status" className="mb-0 text-sm">
          Waiting for generation to queue before changing materials.
        </p>
      )}
      {isSelectionPending && (
        <p role="status" className="mb-0 text-sm">
          Saving material selection…
        </p>
      )}
      {selectionError && (
        <div className="mt-3 text-sm">
          <p role="alert" className="text-destructive">
            Your change{failedTitle ? ' to ' + failedTitle : ''} was not confirmed. Generation is
            paused until you retry or change the selection.
          </p>
          <Button variant="outline" className="min-h-11" onClick={materials.handleRetrySelection}>
            Retry selection
          </Button>
        </div>
      )}
    </section>
  );
}
