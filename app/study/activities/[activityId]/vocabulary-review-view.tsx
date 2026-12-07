import type { ReactNode } from 'react';
import { Button } from '@/app/components/ui/button';
import { StudyNumber } from '@/app/components/study-number';
import type { TActivityDetail } from '@/lib/study-activity-views';

export const activityReviewClassName =
  'mx-auto max-w-5xl wrap-anywhere px-4 py-8 sm:px-6 ' +
  '[&_[data-slot=button]]:min-h-11 [&_select]:min-h-11 ' +
  '[&_input:not([type=checkbox]):not([type=radio])]:min-h-11';

/** Present scheduled or preview context without fetching or revealing an answer. */
export function VocabularyReviewToolbar({
  isPreview,
  isLoading,
  onReturnToReview,
}: {
  isPreview: boolean;
  isLoading: boolean;
  onReturnToReview: () => void;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
      <span className="font-semibold text-primary">
        {isPreview ? 'Preview only · No schedule changes' : 'Scheduled review'}
      </span>
      {isPreview && (
        <Button variant="outline" disabled={isLoading} onClick={onReturnToReview}>
          Return to review
        </Button>
      )}
    </div>
  );
}

/** Keep review counts below the card using the live summary presentation. */
export function VocabularyReviewSummary({
  queue,
}: {
  queue: Pick<
    NonNullable<TActivityDetail['queue']>,
    'due' | 'new' | 'remaining' | 'cards' | 'upcoming'
  >;
}) {
  return (
    <>
      <dl className="m-0 flex flex-wrap justify-center gap-x-8 gap-y-3 py-2 text-center">
        {[
          { label: 'Due', count: queue.due },
          { label: 'New available', count: Math.min(queue.new, queue.remaining) },
          { label: 'Cards reviewed today', count: queue.cards },
        ].map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="m-0 text-xl font-semibold tabular-nums">
              <StudyNumber value={item.count} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-center text-xs text-muted-foreground">
        Self-rated recall, not a quiz grade. {queue.upcoming} reviews scheduled for later.
      </p>
    </>
  );
}

/** Share the review flow while the live controller owns reveal, rating, and preview state. */
export function VocabularyReviewFrame({ children }: { children: ReactNode }) {
  return (
    <section className="grid gap-4" aria-label="Vocabulary review">
      {children}
    </section>
  );
}
