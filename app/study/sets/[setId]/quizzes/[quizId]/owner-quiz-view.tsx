import type { ReactNode, Ref } from 'react';
import Link from 'next/link';
import { Badge } from '@/app/components/ui/badge';
import type { TOwnerQuiz } from '@/lib/quiz-detail';

/** Present the owner quiz heading and review layout without edit controllers. */
export function OwnerQuizView({
  setId,
  details,
  headingRef,
  actions,
  children,
}: {
  setId: string;
  details: Pick<TOwnerQuiz, 'quiz' | 'moderationHold' | 'publication' | 'difficulty' | 'revision'>;
  headingRef?: Ref<HTMLHeadingElement>;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <Link href={`/study?setId=${setId}`} className="toplink">
        Back to study set
      </Link>
      <h1 ref={headingRef} tabIndex={-1} className="break-words">
        {details.quiz.title}
      </h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {details.moderationHold && <Badge variant="outline">Moderation hold</Badge>}
        <Badge variant="secondary">{details.publication ? 'Public' : 'Private'}</Badge>
        <Badge variant="outline" className="capitalize">
          {details.difficulty}
        </Badge>
        <span className="text-sm text-muted-foreground">Revision {details.revision + 1}</span>
      </div>
      {(details.quiz.author || details.publication?.displayName) && (
        <p className="break-words text-sm text-muted-foreground">
          By {details.quiz.author || details.publication?.displayName}
        </p>
      )}
      {details.quiz.description && (
        <p className="whitespace-pre-wrap break-words">{details.quiz.description}</p>
      )}
      {details.quiz.topic && (
        <p>
          <strong>Topic</strong> {details.quiz.topic}
        </p>
      )}
      {Boolean(details.quiz.tags?.length) && (
        <ul className="mb-4 flex list-none flex-wrap gap-2 p-0" aria-label="Quiz tags">
          {details.quiz.tags?.map((tag) => (
            <li key={tag}>
              <Badge>{tag}</Badge>
            </li>
          ))}
        </ul>
      )}
      {actions}
      {children}
    </div>
  );
}
