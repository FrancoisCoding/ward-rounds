'use client';

import { CapturedReviewLoading } from '@/app/components/loading/captured-review';
import { ActivityReviewHeading } from './activity-review-heading';
import { activityKindHeader, activityStatusHeader } from '@/lib/study-activities';
import { ContentLoading } from '@/app/components/content-loading';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { toast } from 'sonner';
import { LoaderCircle } from 'lucide-react';
import { useStudyScope } from '@/app/components/application-shell';
import { Button } from '@/app/components/ui/button';
import { ActionDialog } from '@/app/components/ui/dialog';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { json, send } from '@/app/study/requests';
import { activityDetailSchema } from '@/lib/study-activity-views';
import type { TActivityAction } from '@/lib/study-activities';
import type { TActivityDetail } from '@/lib/study-activity-views';
import { VocabularyReview, VocabularyPreferences } from './vocabulary-review';
import { VocabularyNotes } from './vocabulary-notes';
import { ScenarioPractice } from './scenario';

/** Open a private study activity and poll durable generation progress. */
export function ActivityWorkspace({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const [pendingReviewId, setPendingReviewId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [isOptionsOpen, setOptionsOpen] = useState(false);
  const [isManagingNotes, setManagingNotes] = useState(false);
  const lastDetail = useRef<TActivityDetail | null>(null);
  const endpoint = '/api/study-activities/' + id;
  const query = useQuery({
    queryKey: ['study-activity', id, page, search, isManagingNotes],
    retry: false,
    placeholderData: (previous) => (previous?.id === id ? previous : undefined),
    queryFn: () =>
      send(
        endpoint +
          '?page=' +
          page +
          '&q=' +
          encodeURIComponent(search) +
          (isManagingNotes ? '&manage=notes' : ''),
        activityDetailSchema,
        undefined,
        (headers) => {
          const metadata = activityDetailSchema.pick({ kind: true, status: true }).safeParse({
            kind: headers.get(activityKindHeader),
            status: headers.get(activityStatusHeader),
          });
          if (
            metadata.success &&
            metadata.data.kind === 'vocabulary' &&
            metadata.data.status === 'completed'
          )
            setPendingReviewId(id);
          else setPendingReviewId((current) => (current === id ? null : current));
        },
      ),
    refetchInterval: (state) =>
      ['queued', 'processing'].includes(state.state.data?.status ?? '')
        ? 2000
        : state.state.data?.kind === 'vocabulary'
          ? 60000
          : false,
  });
  if (query.data) lastDetail.current = query.data;
  const detail = query.data ?? (lastDetail.current?.id === id ? lastDetail.current : null);
  useStudyScope(detail?.study_set_id, detail?.kind === 'vocabulary' ? 'vocabulary' : 'quizzes');
  if (!detail)
    return query.error ? (
      <div role="alert" className="min-h-[65svh]">
        <p>{query.error.message}</p>
        <Button onClick={() => query.refetch()}>Reload activity</Button>
      </div>
    ) : pendingReviewId === id ? (
      <CapturedReviewLoading label="Loading study activity" />
    ) : (
      <ContentLoading label="Loading study activity" layout="review" />
    );
  return (
    <div className="grid gap-5">
      <ActivityReviewHeading
        setId={detail.study_set_id}
        kind={detail.kind}
        title={detail.title}
        description={detail.description}
      />
      {['queued', 'processing'].includes(detail.status) && (
        <p role="status" className="flex gap-2">
          <LoaderCircle
            className="size-5 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          {detail.status === 'queued'
            ? 'Queued for generation'
            : 'Generating from selected material…'}
        </p>
      )}
      {detail.error_message && <p role="alert">{detail.error_message}</p>}
      {query.error && (
        <div role="alert" className="min-h-[65svh]">
          <p>{query.error.message}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            Reload deck
          </Button>
        </div>
      )}
      <div className="flex justify-end">
        <ActionDialog
          trigger={detail.kind === 'vocabulary' ? 'Deck options' : 'Activity options'}
          title={
            isManagingNotes
              ? 'Manage cards'
              : detail.kind === 'vocabulary'
                ? 'Deck options'
                : 'Activity options'
          }
          description="Manage content, sources, export, and study preferences."
          isOpen={isOptionsOpen}
          onOpenChange={(isOpen) => {
            setOptionsOpen(isOpen);
            if (!isOpen) setManagingNotes(false);
          }}
        >
          <div className="grid gap-5">
            {isManagingNotes ? (
              <>
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => setManagingNotes(false)}
                >
                  Back to deck options
                </Button>
                {query.isPlaceholderData ? (
                  <p role="status">Loading editable notes…</p>
                ) : (
                  <VocabularyNotes
                    detail={detail}
                    endpoint={endpoint}
                    search={search}
                    onSearch={(value) => {
                      setSearch(value);
                      setPage(1);
                    }}
                    onPage={setPage}
                    onSaved={() => query.refetch()}
                  />
                )}
              </>
            ) : (
              <>
                <ActivityControls
                  key={detail.id + ':' + detail.revision}
                  detail={detail}
                  endpoint={endpoint}
                  onSaved={() => query.refetch()}
                />
                {!!detail.coverage.length && (
                  <details className="rounded-lg border border-border p-3">
                    <summary className="min-h-11 cursor-pointer font-semibold">
                      Source coverage and gaps
                    </summary>
                    <ul className="pl-5">
                      {detail.coverage.map((message, index) => (
                        <li key={index}>{message}</li>
                      ))}
                    </ul>
                  </details>
                )}
                {detail.status === 'completed' && detail.kind === 'vocabulary' && (
                  <>
                    <VocabularyPreferences
                      detail={detail}
                      endpoint={endpoint}
                      onSaved={() => query.refetch()}
                    />
                    <Button variant="outline" onClick={() => setManagingNotes(true)}>
                      Manage cards
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </ActionDialog>
      </div>
      {detail.kind === 'vocabulary' &&
        (detail.status === 'completed' || detail.cards.length > 0) && (
          <VocabularyReview
            key={detail.queue?.card?.id + ':' + detail.queue?.card?.revision}
            detail={detail}
            endpoint={endpoint}
            onSaved={() => query.refetch()}
          />
        )}
      {detail.status === 'completed' && detail.kind === 'scenario' && (
        <ScenarioPractice detail={detail} endpoint={endpoint} onSaved={() => query.refetch()} />
      )}
    </div>
  );
}

function ActivityControls({
  detail,
  endpoint,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(detail.title);
  const [description, setDescription] = useState(detail.description);
  const [isDeleting, setDeleting] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');
  const download = useRef<HTMLAnchorElement>(null);
  const moreRequest = useRef(crypto.randomUUID());
  const router = useRouter();
  const change = useMutation({
    onError: (error) => toast.error(error.message),
    mutationFn: (action: TActivityAction) =>
      send(endpoint, z.object({ saved: z.boolean() }), json('POST', action)),
    onSuccess: (_, action) => {
      toast.success('Activity updated.');
      if (action.action === 'delete')
        router.push('/study/sets/' + detail.study_set_id + '/activities');
      else onSaved();
    },
  });
  const more = useMutation({
    onError: (error) => toast.error(error.message),
    mutationFn: () =>
      send(
        '/api/study-sets/' + detail.study_set_id + '/activities',
        z.object({ id: z.uuid() }),
        json('POST', {
          requestId: moreRequest.current,
          kind: 'vocabulary',
          difficulty: 'easy',
          variants: detail.variants,
          excludeTerms: [],
          fromActivityId: detail.id,
        }),
      ),
    onSuccess: (value) => router.push('/study/activities/' + value.id),
  });
  const exportDeck = useMutation({
    onError: (error) => toast.error(error.message),
    mutationFn: async () => {
      const response = await fetch(endpoint + '?export=anki', { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not export this deck. Try again.');
      setDownloadUrl(URL.createObjectURL(await response.blob()));
    },
  });
  useEffect(() => {
    if (downloadUrl) download.current?.click();
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);
  function handleMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    change.mutate({ action: 'metadata', title, description, revision: detail.revision });
  }
  return (
    <section className="grid gap-3" aria-label="Activity controls">
      <div className="flex flex-wrap gap-2">
        {['queued', 'processing'].includes(detail.status) && (
          <Button
            variant="outline"
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'cancel' })}
          >
            Cancel generation
          </Button>
        )}
        {['failed', 'cancelled'].includes(detail.status) && (
          <Button disabled={change.isPending} onClick={() => change.mutate({ action: 'retry' })}>
            Retry generation
          </Button>
        )}
        {detail.kind === 'vocabulary' && detail.status === 'completed' && (
          <>
            <Button
              variant="outline"
              disabled={exportDeck.isPending}
              onClick={() => exportDeck.mutate()}
            >
              {exportDeck.isPending ? 'Preparing export…' : 'Export for Anki'}
            </Button>
            <Button variant="outline" disabled={more.isPending} onClick={() => more.mutate()}>
              {more.isPending ? 'Queueing…' : 'Generate remaining concepts'}
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={() => setDeleting(true)}>
          Delete activity
        </Button>
      </div>
      {downloadUrl && (
        <a
          className="sr-only"
          ref={download}
          href={downloadUrl}
          download="vocabulary-anki.zip"
          tabIndex={-1}
          aria-hidden="true"
        >
          Download prepared Anki export
        </a>
      )}
      {isDeleting && (
        <div className="rounded-lg border border-border p-4">
          <p>Delete this activity and all its saved attempts or review history?</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'delete' })}
            >
              Confirm delete activity
            </Button>
            <Button variant="outline" onClick={() => setDeleting(false)}>
              Keep activity
            </Button>
          </div>
        </div>
      )}
      {detail.status === 'completed' && (
        <details className="rounded-lg border border-border p-3">
          <summary className="min-h-11 cursor-pointer font-semibold">
            Edit title and description
          </summary>
          <form
            className="mt-3 grid gap-3"
            onSubmit={handleMetadata}
            aria-label="Edit activity details"
          >
            <label className="grid gap-1 text-sm font-semibold">
              Title
              <Input
                value={title}
                required
                maxLength={180}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Description
              <Textarea
                value={description}
                maxLength={2000}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <Button className="justify-self-start" disabled={change.isPending}>
              Save activity details
            </Button>
          </form>
        </details>
      )}
      {(change.error || more.error || exportDeck.error) && (
        <p role="alert">{(change.error ?? more.error ?? exportDeck.error)?.message}</p>
      )}
    </section>
  );
}
