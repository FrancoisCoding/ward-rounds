'use client';

import { RotateCcw } from 'lucide-react';
import { useId, useState, type Ref } from 'react';
import type { TActivityDetail } from '@/lib/study-activity-views';
import { Input } from '@/app/components/ui/input';

/** A single native flip control with one exposed face and no nested interactive content. */
export function VocabularyCard({
  front,
  back,
  context,
  kind,
  isFlipped,
  isLoading,
  isDisabled,
  onFlip,
  buttonRef,
}: {
  front: string;
  back?: string;
  context?: string;
  kind: string;
  isFlipped: boolean;
  isLoading: boolean;
  isDisabled: boolean;
  onFlip: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const hint = useId();
  const contextId = useId();
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-pressed={isFlipped}
      disabled={isDisabled || isLoading}
      aria-label={isFlipped
        ? 'Answer: ' + back + ' Flip back to the prompt.'
        : 'Flip to reveal answer for ' + front}
      aria-describedby={isFlipped && context ? hint + ' ' + contextId : hint}
      onClick={onFlip}
      className="group relative flex min-h-80 w-full cursor-pointer flex-col items-center justify-center
        gap-6 rounded-xl border-2 border-primary/25 bg-card px-5 py-8 text-center shadow-sm
        transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-4
        focus-visible:outline-primary disabled:cursor-wait sm:min-h-96 sm:px-10"
      data-side={isFlipped ? 'answer' : 'prompt'}
    >
      <span className="text-xs font-semibold uppercase tracking-widest text-primary">
        {isFlipped
          ? 'Answer'
          : kind === 'reverse'
            ? 'Recall the term'
            : kind === 'cloze'
              ? 'Complete the blank'
              : 'Recall the definition'}
      </span>
      <span
        key={isFlipped ? 'back' : 'front'}
        className="flashcard-face block max-w-2xl whitespace-pre-wrap
        wrap-anywhere text-2xl leading-relaxed font-semibold text-foreground sm:text-4xl"
      >
        {isFlipped ? back : front}
      </span>
      {isFlipped && context && (
        <span id={contextId} className="max-w-xl whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-muted-foreground">
          {context}
        </span>
      )}
      <span id={hint} className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <RotateCcw
          className="size-4 transition-transform group-hover:-rotate-12 motion-reduce:transform-none"
          aria-hidden="true"
        />
        {isLoading
          ? 'Revealing…'
          : isFlipped
            ? 'Flip back to the prompt'
            : 'Flip to reveal · Click, tap, or press Space'}
      </span>
    </button>
  );
}

/** Show every prompt variant immediately, keeping browsing separate from scheduled ratings. */
export function VocabularyCardList({
  cards,
  selectedId,
  reviewId,
  isDisabled,
  onPreview,
}: {
  cards: TActivityDetail['cards'];
  selectedId?: string;
  reviewId?: string;
  isDisabled: boolean;
  onPreview: (card: TActivityDetail['cards'][number]) => void;
}) {
  const [search, setSearch] = useState('');
  const visible = cards.filter((card) =>
    [card.front, card.kind].join(' ').toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section aria-labelledby="deck-card-list" className="mt-5 border-t border-border pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="deck-card-list" className="m-0 text-xl">
          All cards{' '}
          <span className="text-sm font-normal text-muted-foreground">({cards.length})</span>
        </h2>
        <Input
          type="search"
          aria-label="Search card prompts"
          className="min-h-11 w-full sm:w-64"
          value={search}
          placeholder="Find a card…"
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Select a card to preview it. Browsing does not change your review schedule.
      </p>
      {!visible.length && (
        <p role="status">{cards.length ? 'No matching cards.' : 'No cards are available yet.'}</p>
      )}
      <ol className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        {visible.map((card) => (
          <li key={card.id} className="min-w-0">
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => onPreview(card)}
              aria-pressed={selectedId === card.id}
              aria-label={'Preview ' + card.kind + ': ' + card.front}
              className="grid min-h-20 w-full cursor-pointer gap-2 rounded-lg border border-border bg-card p-3
                text-left transition-colors hover:border-primary focus-visible:outline-2
                focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:border-primary
                aria-pressed:bg-ward-mint disabled:cursor-wait disabled:opacity-60"
            >
              <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                <span>
                  {card.kind === 'basic'
                    ? 'Term → definition'
                    : card.kind === 'reverse'
                      ? 'Definition → term'
                      : 'Fill in the blank'}
                </span>
                {card.is_suspended && <span>Suspended</span>}
                {reviewId === card.id && (
                  <span className="font-semibold text-primary">Current review</span>
                )}
              </span>
              <span className="wrap-anywhere text-sm font-medium">{card.front}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
