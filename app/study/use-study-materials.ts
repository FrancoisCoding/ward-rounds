'use client';

import { hasReadableSourceText } from '@/lib/study-contract';

import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { setDetailsSchema, sourceSelectionSchema } from '@/lib/study-contract';
import { useState } from 'react';
import { json, send } from './requests';
import type { ISetDetails } from './study-ui';

interface ISourceSelection {
  id: string;
  is_selected: boolean;
}

/** Share confirmed materials and unresolved selection writes within the authenticated study cache. */
export function useStudyMaterials(setId?: string) {
  const client = useQueryClient();
  const [pendingInput, setPendingInput] = useState<ISourceSelection | null>(null);
  const key = ['study-set', setId];
  const selectionKey = ['source-selection', setId];
  const generationKey = ['study-generation', setId];
  const isGenerationSubmitting = useIsMutating({ mutationKey: generationKey, exact: true }) > 0;
  const sources = useQuery({
    queryKey: key,
    queryFn: () => send('/api/study-sets/' + setId, setDetailsSchema),
    enabled: Boolean(setId),
  });
  const writes = useMutationState({
    filters: { mutationKey: selectionKey, exact: true },
    select: (mutation) => ({
      status: mutation.state.status,
      submittedAt: mutation.state.submittedAt,
      input: sourceSelectionSchema.safeParse(mutation.state.variables).data,
      error: mutation.state.error instanceof Error ? mutation.state.error : null,
    }),
  });
  const latest = [...writes].sort((left, right) => left.submittedAt - right.submittedAt).at(-1);
  const isSelectionPending =
    Boolean(pendingInput) || writes.some((write) => write.status === 'pending');
  const selectionError = latest?.status === 'error' ? latest.error : null;
  const failedSelection = latest?.status === 'error' ? latest.input : undefined;
  const pendingSelection =
    pendingInput ?? (latest?.status === 'pending' ? latest.input : undefined);
  const selection = useMutation({
    mutationKey: selectionKey,
    gcTime: Infinity,
    mutationFn: async (input: ISourceSelection) => {
      if (!setId || !input) throw new Error('Choose a study material first.');
      const saved = await send(
        '/api/study-sets/' + setId,
        sourceSelectionSchema,
        json('PATCH', { ...input }),
      );
      if (saved.id !== input.id || saved.is_selected !== input.is_selected) {
        throw new Error('Could not confirm the selection. Retry your change.');
      }
      return saved;
    },
    onMutate: () => {
      for (const previous of client
        .getMutationCache()
        .findAll({ mutationKey: selectionKey, exact: true })) {
        if (previous.state.status !== 'pending') client.getMutationCache().remove(previous);
      }
    },
    onSettled: () => setPendingInput(null),
    onSuccess: async (saved) => {
      client.setQueriesData<ISetDetails>({ queryKey: key }, (current) =>
        current
          ? {
              ...current,
              study_sources: current.study_sources.map((source) =>
                source.id === saved.id ? { ...source, is_selected: saved.is_selected } : source,
              ),
            }
          : current,
      );
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const selected = sources.data?.study_sources.filter((source) => source.is_selected) ?? [];
  const selectedTextCount = selected.filter((source) =>
    source.study_source_sections.some(hasReadableSourceText),
  ).length;
  const canGenerate =
    Boolean(sources.data) &&
    !sources.isFetching &&
    !sources.isError &&
    !isSelectionPending &&
    !isGenerationSubmitting &&
    !selectionError &&
    selectedTextCount > 0 &&
    selected.length <= 24;

  function handleSelection(id: string, isSelected: boolean) {
    if (
      client.isMutating({ mutationKey: selectionKey, exact: true }) ||
      client.isMutating({ mutationKey: generationKey, exact: true })
    )
      return;
    const input = { id, is_selected: isSelected };
    setPendingInput(input);
    selection.mutate(input);
  }
  function handleRetrySelection() {
    if (failedSelection) handleSelection(failedSelection.id, failedSelection.is_selected);
  }
  return {
    sources,
    selected,
    selectedTextCount,
    canGenerate,
    isSelectionPending,
    isGenerationSubmitting,
    selectionError,
    pendingSelection,
    failedSelection,
    handleSelection,
    handleRetrySelection,
  };
}
