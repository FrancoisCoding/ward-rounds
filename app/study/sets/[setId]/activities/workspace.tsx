'use client';

import { ContentLoading } from '@/app/components/content-loading';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, BookOpen, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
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
  return (
    <div className="grid gap-5">
      <header>
        <h1 className="mb-2 text-3xl">
          {kind === 'scenario' ? 'Patient scenario history' : 'Vocabulary decks'}
        </h1>
        <p className="m-0 text-muted-foreground">
          Patient cases are now included in medium and hard quizzes. Build vocabulary here or
          revisit earlier scenarios.
        </p>
      </header>
      <nav aria-label="Study activities" className="flex flex-wrap gap-2">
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
            {value === 'scenario' ? 'Scenario history' : 'Vocabulary'}
          </Button>
        ))}
      </nav>
      {kind === 'vocabulary' && (
        <Card>
          <CardHeader>
            <h2 className="m-0 text-xl">Build vocabulary cards</h2>
          </CardHeader>
          <CardContent className="grid gap-4">
            <SelectedMaterials setId={setId} isDisabled={generate.isPending} />
              <fieldset className="grid gap-3 md:grid-cols-3">
                <legend className="mb-2 text-sm font-semibold">Card types</legend>
                {cardKinds.map((value) => {
                  const format = {
                    basic: {
                      title: 'Term → definition',
                      description: 'Recall what a term means.',
                      prompt: 'Tachycardia',
                      answer: 'An abnormally fast heart rate.',
                    },
                    reverse: {
                      title: 'Definition → term',
                      description: 'Name the term from its meaning.',
                      prompt: 'An abnormally fast heart rate.',
                      answer: 'Tachycardia',
                    },
                    cloze: {
                      title: 'Fill in the blank',
                      description: 'Recall a missing word in context.',
                      prompt: 'An abnormally fast heart rate is called ____.',
                      answer: 'Tachycardia',
                    },
                  }[value];
                  const isSelected = variants.includes(value);
                  return (
                    <label
                      key={value}
                      className="grid cursor-pointer content-start gap-3 rounded-lg border
                        border-border bg-card p-4 has-[:checked]:border-primary
                        has-[:checked]:bg-accent/40 has-[:focus-visible]:ring-2
                        has-[:focus-visible]:ring-ring"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          aria-label={format.title}
                          className="size-5 shrink-0 accent-primary"
                          checked={isSelected}
                          onChange={(event) =>
                            setVariants((current) =>
                              event.target.checked
                                ? [...current, value]
                                : current.filter((item) => item !== value),
                            )
                          }
                        />
                        {format.title}
                      </span>
                      <span className="text-sm text-muted-foreground">{format.description}</span>
                      <span className="grid gap-2 border-t border-border pt-3 text-sm">
                        <span><span className="font-semibold">Prompt: </span>{format.prompt}</span>
                        <span><span className="font-semibold">Answer: </span>{format.answer}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {!variants.length && (
                <p role="status" className="m-0 text-sm text-muted-foreground">
                  Choose at least one card type to generate a deck.
                </p>
              )}
            <Button
              className="min-h-11 justify-self-start"
              disabled={
                generate.isPending || !materials.canGenerate || (kind === 'vocabulary' && !variants.length)
              }
              onClick={() => { if (materials.canGenerate) generate.mutate(); }}
            >
              {generate.isPending && (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              {generate.isPending ? 'Queueing…' : 'Generate vocabulary'}
            </Button>
            {generate.isPending && <p role="status">Preparing generation…</p>}
          </CardContent>
        </Card>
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
      {list.isPending && <ContentLoading label="Loading activities" layout="list" isCompact />}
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
