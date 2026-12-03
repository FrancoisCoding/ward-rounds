'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import QuizCitations from '@/app/components/quiz-citations';
import { json, send } from '@/app/study/requests';
import {
  revealSchema,
  vocabularyPreviewSchema,
  type TActivityDetail,
} from '@/lib/study-activity-views';
import type { TActivityAction } from '@/lib/study-activities';
import { VocabularyCard, VocabularyCardList } from './vocabulary-card';

const saved = z.object({ saved: z.boolean() });
const ratings = [
  { value: 'again', title: 'Again', hint: 'I did not recall it' },
  { value: 'hard', title: 'Hard', hint: 'Recalled with difficulty' },
  { value: 'good', title: 'Good', hint: 'Recalled normally' },
  { value: 'easy', title: 'Easy', hint: 'Recalled readily' },
] as const;

/** Set the shared daily new-card allowance and timezone without changing account profile UI. */
export function VocabularyPreferences({
  detail,
  endpoint,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const prefs = detail.queue?.preferences;
  const [timezone, setTimezone] = useState(prefs?.timezone ?? 'UTC');
  const [limit, setLimit] = useState(prefs?.newLimit ?? 20);
  useEffect(() => {
    if (!prefs?.isConfigured) setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [prefs?.isConfigured]);
  const change = useMutation({
    mutationFn: () =>
      send(endpoint, saved, json('POST', { action: 'preferences', timezone, newLimit: limit })),
    onSuccess: () => {
      toast.success('Review preferences saved.');
      onSaved();
    },
  });
  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    change.mutate();
  }
  return (
    <details className="rounded-lg border border-border bg-card p-4">
      <summary className="min-h-11 cursor-pointer font-semibold">Review preferences</summary>
      <form
        className="mt-3 grid max-w-lg gap-3"
        onSubmit={handleSave}
        aria-label="Review preferences"
      >
        <label className="grid gap-1 text-sm font-semibold">
          Study timezone
          <Input value={timezone} onChange={(event) => setTimezone(event.target.value)} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          New cards per day across all decks
          <Input
            type="number"
            min={0}
            max={100}
            value={limit}
            required
            onChange={(event) => setLimit(Number(event.target.value))}
          />
        </label>
        <p className="m-0 text-sm text-muted-foreground">
          Due reviews remain available when your new-card limit is reached.
        </p>
        {change.error && <p role="alert">{change.error.message}</p>}
        <Button className="justify-self-start min-h-11" disabled={change.isPending}>
          Save review preferences
        </Button>
      </form>
    </details>
  );
}

/** Review a scheduled card or browse an ungraded preview without replacing review state. */
export function VocabularyReview({
  detail,
  endpoint,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const card = detail.status === 'completed' ? detail.queue?.card : null;
  const [answer, setAnswer] = useState<z.infer<typeof revealSchema> | null>(null);
  const [isFlipped, setFlipped] = useState(false);
  const [preview, setPreview] = useState<TActivityDetail['cards'][number] | null>(null);
  const [previewAnswer, setPreviewAnswer] = useState<z.infer<
    typeof vocabularyPreviewSchema
  > | null>(null);
  const [isPreviewFlipped, setPreviewFlipped] = useState(false);
  const pending = useRef<Extract<TActivityAction, { action: 'rate' }> | null>(null);
  const cardButton = useRef<HTMLButtonElement>(null);
  const emptyHeading = useRef<HTMLHeadingElement>(null);
  const reveal = useMutation({
    mutationFn: async () => {
      if (!card) throw new Error('No card is due.');
      if (!detail.queue?.preferences.isConfigured) {
        await send(
          endpoint,
          saved,
          json('POST', {
            action: 'preferences',
            newLimit: 20,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        );
      }
      return send(
        endpoint,
        revealSchema,
        json('POST', { action: 'reveal', cardId: card.id, revision: card.revision }),
      );
    },
    onSuccess: (result) => {
      setAnswer(result);
      setFlipped(true);
    },
  });
  const previewRequest = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('Select a card to preview.');
      return send(endpoint + '?preview=' + preview.id, vocabularyPreviewSchema);
    },
    onSuccess: (result) => {
      setPreviewAnswer(result);
      setPreviewFlipped(true);
    },
  });
  const rate = useMutation({
    mutationFn: (rating: (typeof ratings)[number]['value']) => {
      if (!card || !answer) throw new Error('Reveal the answer before rating.');
      if (!pending.current)
        pending.current = {
          action: 'rate',
          cardId: card.id,
          token: answer.token,
          requestId: crypto.randomUUID(),
          rating,
        };
      return send(endpoint, saved, json('POST', pending.current));
    },
    onSuccess: () => {
      pending.current = null;
      onSaved();
    },
  });
  const isRatingLocked = rate.isPending || rate.isSuccess || Boolean(rate.error);
  const isLoading = preview ? previewRequest.isPending : reveal.isPending;
  useEffect(() => {
    if (!isLoading) {
      if (card || preview) cardButton.current?.focus();
      else emptyHeading.current?.focus();
    }
  }, [card?.id, card?.revision, preview?.id, isLoading]);

  function handleFlip() {
    if (preview) {
      if (previewAnswer) setPreviewFlipped((current) => !current);
      else previewRequest.mutate();
    } else if (answer) setFlipped((current) => !current);
    else reveal.mutate();
  }
  function handlePreview(selected: TActivityDetail['cards'][number]) {
    if (isRatingLocked || isLoading) return;
    setPreview(selected);
    setPreviewAnswer(null);
    setPreviewFlipped(false);
    previewRequest.reset();
  }
  if (!detail.queue) return null;
  const shown = preview ?? card;
  const shownAnswer = preview ? previewAnswer : answer;
  const isShowingAnswer = preview ? isPreviewFlipped : isFlipped;
  const error = rate.error ?? (preview ? previewRequest.error : reveal.error);
  return (
    <section className="grid gap-4" aria-label="Vocabulary review">
      <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-primary">
          {preview ? 'Preview only · No schedule changes' : 'Scheduled review'}
        </span>
        {preview && (
          <Button variant="outline" disabled={isLoading} onClick={() => setPreview(null)}>
            Return to review
          </Button>
        )}
      </div>
      {shown ? (
        <VocabularyCard
          front={preview ? (previewAnswer?.front ?? shown.front) : shown.front}
          back={shownAnswer?.back}
          context={shownAnswer?.context}
          kind={shown.kind}
          isFlipped={isShowingAnswer}
          isLoading={isLoading}
          isDisabled={isRatingLocked}
          onFlip={handleFlip}
          buttonRef={cardButton}
        />
      ) : (
        <Card>
          <CardContent className="grid min-h-64 place-content-center text-center">
            <h2 ref={emptyHeading} tabIndex={-1} className="text-2xl">
              {detail.status === 'completed'
                ? "You're caught up for now"
                : 'Your deck is taking shape'}
            </h2>
            <p>
              {detail.status === 'completed'
                ? 'Browse your cards below, or return when the next review is due.'
                : 'You can preview available cards while generation continues.'}
            </p>
            {detail.queue.nextDue && (
              <p className="text-sm text-muted-foreground">
                Next review: {new Date(detail.queue.nextDue).toLocaleString()}
              </p>
            )}
            <Button variant="outline" className="justify-self-center" onClick={onSaved}>
              Check due cards
            </Button>
          </CardContent>
        </Card>
      )}
      {!preview && answer && isFlipped && (
        <fieldset disabled={isRatingLocked} className="grid gap-2">
          <legend className="mb-3 w-full text-center text-sm font-semibold">
            How well did you recall it?
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ratings.map((item) => (
              <Button
                key={item.value}
                type="button"
                variant={item.value === 'good' ? 'default' : 'outline'}
                className="h-auto min-h-16 flex-col gap-1 whitespace-normal px-2 py-3"
                onClick={() => rate.mutate(item.value)}
              >
                <strong>{item.title}</strong>
                <span className="text-xs font-normal">{item.hint}</span>
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      {rate.isPending && <p role="status">Saving review…</p>}
      {rate.isSuccess && <p role="status">Review saved. Loading your next card…</p>}
      {error && (
        <div role="alert">
          <p>{error.message}</p>
          {rate.error && pending.current ? (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  if (pending.current) rate.mutate(pending.current.rating);
                }}
              >
                Retry saving rating
              </Button>
              <Button variant="outline" onClick={onSaved}>
                Reload current review
              </Button>
            </div>
          ) : (
            <Button onClick={handleFlip}>Retry reveal</Button>
          )}
        </div>
      )}
      <dl className="m-0 flex flex-wrap justify-center gap-x-8 gap-y-3 py-2 text-center">
        {[
          { label: 'Due', count: detail.queue.due },
          { label: 'New available', count: Math.min(detail.queue.new, detail.queue.remaining) },
          { label: 'Cards reviewed today', count: detail.queue.cards },
        ].map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="m-0 text-xl font-semibold tabular-nums"><StudyNumber value={item.count} /></dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-center text-xs text-muted-foreground">
        Self-rated recall, not a quiz grade. {detail.queue.upcoming} reviews scheduled for later.
      </p>
      {shownAnswer && isShowingAnswer && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer font-semibold">Source references</summary>
          <QuizCitations citations={shownAnswer.references} />
        </details>
      )}
      <VocabularyCardList
        cards={detail.cards}
        selectedId={preview?.id}
        reviewId={card?.id}
        isDisabled={isRatingLocked || isLoading}
        onPreview={handlePreview}
      />
    </section>
  );
}
