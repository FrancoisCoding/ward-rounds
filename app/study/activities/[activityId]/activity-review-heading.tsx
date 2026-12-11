import Link from 'next/link';
import type { activityKinds } from '@/lib/study-activities';

/** Share the real activity title and return link without loading private activity content. */
export function ActivityReviewHeading({
  setId,
  kind,
  title,
  description,
}: {
  setId: string;
  kind: (typeof activityKinds)[number];
  title: string;
  description: string;
}) {
  return (
    <>
      <Link
        href={'/study/sets/' + setId + '/activities?kind=' + kind}
        className="toplink inline-flex min-h-11 items-center text-sm"
      >
        {kind === 'vocabulary' ? 'Back to vocabulary decks' : 'Back to scenario history'}
      </Link>
      <header>
        <p className="mb-1 text-sm font-semibold text-primary">
          {kind === 'scenario' ? 'Patient scenarios · Exam mode' : 'Vocabulary · Spaced recall'}
        </p>
        <h1 className="m-0 wrap-anywhere text-3xl">{title}</h1>
        {description && <p className="whitespace-pre-wrap">{description}</p>}
      </header>
    </>
  );
}
