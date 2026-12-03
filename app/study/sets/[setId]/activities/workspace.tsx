'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, BookOpen, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { json, send } from '@/app/study/requests';
import { activityListSchema } from '@/lib/study-activity-views';
import { cardKinds, type TActivityAction } from '@/lib/study-activities';
import { setDetailsSchema } from '@/lib/study-contract';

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
  const [difficulty, setDifficulty] = useState('easy');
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
  const sources = useQuery({
    queryKey: ['activity-sources', setId],
    queryFn: () => send('/api/study-sets/' + setId, setDetailsSchema),
  });
  const selected = sources.data?.study_sources.filter((source) => source.is_selected).length ?? 0;
  const generate = useMutation({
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
          variants: kind === 'scenario' ? ['basic'] : variants,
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
  const error = generate.error ?? manage.error ?? list.error ?? sources.error;
  return (
    <div className="grid gap-5">
      <header>
        <h1 className="mb-2 text-3xl">Practice your way</h1>
        <p className="m-0 text-muted-foreground">
          Apply your notes to a patient case, or build lasting recall.
        </p>
      </header>
      <nav aria-label="Study activities" className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href={'/study?setId=' + setId}>Quizzes</Link>
        </Button>
        {(['scenario', 'vocabulary'] as const).map((value) => (
          <Button
            key={value}
            aria-pressed={kind === value}
            variant={kind === value ? 'secondary' : 'outline'}
            className="min-h-11"
            onClick={() => {
              setKind(value);
              setPage(1);
            }}
          >
            {value === 'scenario' ? 'Patient scenarios' : 'Vocabulary'}
          </Button>
        ))}
      </nav>
      <Card>
        <CardHeader>
          <h2 className="m-0 text-xl">
            {kind === 'scenario' ? 'Build patient scenarios' : 'Build vocabulary cards'}
          </h2>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="m-0 text-sm text-muted-foreground">
            {selected} selected materials. Change your selection in the study library.
          </p>
          {kind === 'scenario' ? (
            <>
              <p className="m-0 text-sm">
                Patient chart → priority action → diagnosis → continued care. Explanations appear
                after each complete case. Branching comes later.
              </p>
              <label className="grid max-w-xs gap-1 text-sm font-semibold">
                Reasoning difficulty
                <NativeSelect
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value)}
                >
                  {['easy', 'medium', 'hard'].map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {value[0].toUpperCase() + value.slice(1)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
            </>
          ) : (
            <fieldset className="flex flex-wrap gap-4">
              <legend className="mb-2 text-sm font-semibold">Card types</legend>
              {cardKinds.map((value) => (
                <label key={value} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={variants.includes(value)}
                    onChange={(event) =>
                      setVariants((current) =>
                        event.target.checked
                          ? [...current, value]
                          : current.filter((item) => item !== value),
                      )
                    }
                  />
                  {value === 'basic'
                    ? 'Term → definition'
                    : value === 'reverse'
                      ? 'Definition → term'
                      : 'Fill in the blank'}
                </label>
              ))}
            </fieldset>
          )}
          <Button
            className="min-h-11 justify-self-start"
            disabled={
              generate.isPending || !selected || (kind === 'vocabulary' && !variants.length)
            }
            onClick={() => generate.mutate()}
          >
            {generate.isPending && (
              <LoaderCircle
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            )}
            {generate.isPending
              ? 'Queueing…'
              : kind === 'scenario'
                ? 'Generate patient scenarios'
                : 'Generate vocabulary'}
          </Button>
          {generate.isPending && <p role="status">Preparing generation…</p>}
        </CardContent>
      </Card>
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
      {list.isPending && <p role="status">Loading activities…</p>}
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {list.data?.items.map((item) => (
          <li key={item.id} className="min-w-0">
            <Card className="h-full gap-3">
              <CardHeader className="gap-2">
                <div className="flex items-center gap-2 text-primary">
                  {item.kind === 'scenario' ? (
                    <ClipboardList aria-hidden="true" />
                  ) : (
                    <BookOpen aria-hidden="true" />
                  )}
                  <Badge variant="secondary">{item.status}</Badge>
                </div>
                <h2 className="m-0 wrap-anywhere text-xl">{item.title}</h2>
              </CardHeader>
              <CardContent className="grid gap-3">
                {['queued', 'processing'].includes(item.status) && (
                  <p role="status" className="flex gap-2 text-sm">
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-5 shrink-0 animate-spin motion-reduce:animate-none"
                    />
                    {item.status === 'queued'
                      ? 'Queued for generation'
                      : 'Generating from your sources…'}
                  </p>
                )}
                {item.error_message && (
                  <p className="text-sm text-destructive">{item.error_message}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <Link href={'/study/activities/' + item.id}>
                      {item.status === 'completed' ? 'Open activity' : 'View progress'}
                    </Link>
                  </Button>
                  {['failed', 'cancelled', 'queued', 'processing'].includes(item.status) && (
                    <Button
                      variant="outline"
                      disabled={manage.isPending}
                      onClick={() =>
                        manage.mutate({
                          id: item.id,
                          action: {
                            action: ['queued', 'processing'].includes(item.status)
                              ? 'cancel'
                              : 'retry',
                          },
                        })
                      }
                    >
                      {['queued', 'processing'].includes(item.status)
                        ? 'Cancel generation'
                        : 'Retry generation'}
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => setConfirmDelete(item.id)}>
                    Delete activity
                  </Button>
                </div>
                {confirmDelete === item.id && (
                  <div className="rounded-md border border-border p-3">
                    <p className="text-sm">Delete this activity and its saved study history?</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="destructive"
                        disabled={manage.isPending}
                        onClick={() => manage.mutate({ id: item.id, action: { action: 'delete' } })}
                      >
                        Confirm delete
                      </Button>
                      <Button variant="outline" onClick={() => setConfirmDelete(null)}>
                        Keep activity
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      {list.data && !list.data.items.length && (
        <p>
          No {kind === 'scenario' ? 'patient scenarios' : 'vocabulary decks'} yet. Select materials
          and generate your first activity.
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
