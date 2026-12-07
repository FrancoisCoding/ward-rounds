'use client';

import { CapturedVocabularyLoading } from '@/app/components/loading/captured-vocabulary';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { ActivityCards } from '@/app/study/activity-cards';
import { ActivityLibraryHeader, VocabularyBuilder } from '@/app/study/vocabulary-builder';
import { json, send } from '@/app/study/requests';
import { activityListSchema } from '@/lib/study-activity-views';
import { cardKinds, type TActivityAction } from '@/lib/study-activities';
import { SelectedMaterials } from '@/app/study/selected-materials';
import { useStudyMaterials } from '@/app/study/use-study-materials';

/** Generate source-based activities and manage their private generation lifecycle. */
export function ActivityLibrary({
  setId,
  initialKind,
}: {
  setId: string;
  initialKind: 'scenario' | 'vocabulary';
}) {
  const [kind, setKind] = useState(initialKind);
  const [page, setPage] = useState(1);
  const difficulty = 'easy';
  const [variants, setVariants] = useState<(typeof cardKinds)[number][]>(['basic']);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const request = useRef<{ key: string; id: string } | null>(null);
  const client = useQueryClient();
  const endpoint = '/api/study-sets/' + setId + '/activities';
  const queryKey = ['study-activities', setId, kind, page];
  const list = useQuery({
    queryKey,
    queryFn: () => send(endpoint + '?page=' + page + '&kind=' + kind, activityListSchema),
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (item) => item.status === 'queued' || item.status === 'processing',
      )
        ? 2000
        : false,
  });
  const materials = useStudyMaterials(setId);
  const sources = materials.sources;
  const generate = useMutation({
    mutationKey: ['study-generation', setId],
    mutationFn: () => {
      const key = JSON.stringify({ kind, difficulty, variants });
      if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
      return send(
        endpoint,
        z.object({ id: z.uuid() }),
        json('POST', {
          requestId: request.current.id,
          kind,
          difficulty,
          variants,
          excludeTerms: [],
        }),
      );
    },
    onSuccess: () => {
      request.current = null;
      toast.success('Generation queued.', { position: 'top-center' });
      client.invalidateQueries({ queryKey: ['study-activities', setId] });
    },
  });
  const manage = useMutation({
    mutationFn: ({ id, action }: { id: string; action: TActivityAction }) =>
      send('/api/study-activities/' + id, z.object({ saved: z.boolean() }), json('POST', action)),
    onSuccess: () => {
      setConfirmDelete(null);
      toast.success('Activity updated.', { position: 'top-center' });
      client.invalidateQueries({ queryKey: ['study-activities', setId] });
    },
  });
  const error = generate.error ?? manage.error ?? list.error;
  if (kind === 'vocabulary' && sources.isPending) {
    return <CapturedVocabularyLoading part="library" label="Loading vocabulary builder" />;
  }
  return (
    <div className="grid gap-5">
      <ActivityLibraryHeader
        kind={kind}
        onKindChange={(value) => {
          setKind(value);
          setPage(1);
        }}
      />
      {kind === 'vocabulary' && (
        <VocabularyBuilder
          materials={
            <SelectedMaterials
              setId={setId}
              materials={materials}
              isDisabled={generate.isPending}
            />
          }
          variants={variants}
          isPending={generate.isPending}
          canGenerate={materials.canGenerate}
          onGenerate={() => {
            if (materials.canGenerate) generate.mutate();
          }}
          onVariantToggle={(value, isSelected) =>
            setVariants((current) =>
              isSelected ? [...current, value] : current.filter((item) => item !== value),
            )
          }
        />
      )}
      {error && (
        <div role="alert">
          <p>{error.message}</p>
          <Button
            variant="outline"
            onClick={() => {
              list.refetch();
              sources.refetch();
            }}
          >
            Reload activities
          </Button>
        </div>
      )}
      {list.isPending && (
        <CapturedVocabularyLoading part="cards" label="Loading activities" isCompact />
      )}
      <ActivityCards
        items={list.data?.items}
        isManaging={manage.isPending}
        confirmDelete={confirmDelete}
        onDeleteTargetChange={setConfirmDelete}
        onManage={(change) => manage.mutate(change)}
      />
      {list.data && !list.data.items.length && (
        <p>
          {kind === 'scenario'
            ? 'No earlier patient scenarios. Generate a medium or hard quiz for new cases.'
            : 'No vocabulary decks yet. Select materials and generate your first deck.'}
        </p>
      )}
      <nav aria-label="Activity pages" className="flex gap-2">
        {page > 1 && (
          <Button variant="outline" onClick={() => setPage((value) => value - 1)}>
            Previous
          </Button>
        )}
        {list.data?.hasMore && (
          <Button variant="outline" onClick={() => setPage((value) => value + 1)}>
            Next
          </Button>
        )}
      </nav>
    </div>
  );
}
