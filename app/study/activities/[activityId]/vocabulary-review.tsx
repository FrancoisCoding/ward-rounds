'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import QuizCitations from '@/app/components/quiz-citations';
import { json, send } from '@/app/study/requests';
import { revealSchema, type TActivityDetail } from '@/lib/study-activity-views';
import type { TActivityAction } from '@/lib/study-activities';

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

/** Present one active-recall card and save an idempotent self-rating before advancing. */
export function VocabularyReview({
  detail,
  endpoint,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const card = detail.queue?.card;
  const [answer, setAnswer] = useState<z.infer<typeof revealSchema> | null>(null);
  const pending = useRef<Extract<TActivityAction, { action: 'rate' }> | null>(null);
  const frontHeading = useRef<HTMLHeadingElement>(null);
  const backHeading = useRef<HTMLHeadingElement>(null);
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
    onSuccess: (result) => setAnswer(result),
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
  useEffect(() => {
    frontHeading.current?.focus();
  }, [card?.id, card?.revision]);
  useEffect(() => {
    if (answer) backHeading.current?.focus();
  }, [answer]);
  if (!detail.queue) return null;
  return (
    <section className="grid gap-4" aria-label="Vocabulary review">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: 'Due', count: detail.queue.due },
          { label: 'New available', count: Math.min(detail.queue.new, detail.queue.remaining) },
          { label: 'Cards reviewed today', count: detail.queue.cards },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-border bg-card p-3">
            <strong className="block text-2xl tabular-nums">{item.count}</strong>
            <span className="text-xs text-muted-foreground">{item.label}</span>
          </div>
        ))}
      </div>
      <p className="m-0 text-sm text-muted-foreground">
        Ratings reflect your own recall, not a quiz grade. {detail.queue.events} review events
        today; repeat reviews count once per card in the total above. {detail.queue.upcoming}{' '}
        reviews scheduled for later.
      </p>
      {card ? (
        <Card>
          <CardHeader className="gap-2">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-primary">
              {card.kind === 'reverse'
                ? 'Recall the term'
                : card.kind === 'cloze'
                  ? 'Complete the blank'
                  : 'Recall the definition'}
            </p>
            <h2 ref={frontHeading} tabIndex={-1} className="m-0 wrap-anywhere text-2xl sm:text-3xl">
              {card.front}
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Try to recall the answer before revealing it.
            </p>
          </CardHeader>
          <CardContent className="grid gap-4">
            {!answer ? (
              <Button
                className="min-h-12 justify-self-start"
                disabled={reveal.isPending}
                onClick={() => reveal.mutate()}
              >
                {reveal.isPending ? 'Revealing…' : 'Reveal answer'}
              </Button>
            ) : (
              <>
                <div className="rounded-lg bg-muted p-4">
                  <h3 ref={backHeading} tabIndex={-1} className="mt-0 text-lg">
                    Answer
                  </h3>
                  <p className="whitespace-pre-wrap wrap-anywhere">{answer.back}</p>
                  {answer.context && (
                    <p className="text-sm whitespace-pre-wrap">{answer.context}</p>
                  )}
                  <details>
                    <summary className="min-h-11 cursor-pointer text-sm font-semibold">
                      Source references
                    </summary>
                    <QuizCitations citations={answer.references} />
                  </details>
                </div>
                <fieldset
                  disabled={rate.isPending || rate.isSuccess || Boolean(rate.error)}
                  className="grid gap-2"
                >
                  <legend className="mb-2 font-semibold">How well did you recall it?</legend>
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
                {rate.isPending && <p role="status">Saving review…</p>}
                {rate.isSuccess && <p role="status">Review saved. Loading your next card…</p>}
              </>
            )}
            {(reveal.error || rate.error) && (
              <div role="alert">
                <p>{(reveal.error ?? rate.error)?.message}</p>
                {rate.error && pending.current && (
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
                )}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-4">
            <h2 ref={frontHeading} tabIndex={-1} className="text-xl">
              You're caught up for now
            </h2>
            <p>
              No cards are currently available. Related cards stay spaced apart until the next study
              day.
            </p>
            {detail.queue.nextDue && (
              <p>Next scheduled review: {new Date(detail.queue.nextDue).toLocaleString()}</p>
            )}
            <p className="text-sm text-muted-foreground">
              You can still browse and edit your notes below.
            </p>
            <Button variant="outline" onClick={onSaved}>
              Check due cards
            </Button>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
