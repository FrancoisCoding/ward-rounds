import Link from 'next/link';
import type { IQuizCitation } from '@/lib/quiz-contract';

export default function QuizCitations({ citations, sourceTitles }: {
  citations: IQuizCitation[];
  sourceTitles?: ReadonlyMap<string, string>;
}) {
  return (
    <ul className="list-disc pl-5">
      {citations.map((citation, index) => (
        <li key={`${citation.sourceId}:${citation.position}:${index}`}>
          <Link prefetch={false} className="font-bold text-primary underline underline-offset-4"
            href={'/study/sources/' + citation.sourceId + '?position=' + citation.position}>
            {sourceTitles?.get(citation.sourceId) ?? citation.sourceTitle} · {citation.label}
          </Link>
          {/^Slide \d+$/.test(citation.label) && (
            <Link prefetch={false} className="ml-2 inline-flex min-h-11 items-center text-sm text-primary underline"
              href={'/study/sources/' + citation.sourceId + '?position=' + citation.position
                + '&visual=1'}>Slide images</Link>
          )}
          <p className="text-ward-muted">
            {citation.evidenceType === 'visual' && 'Visual interpretation · '}
            {citation.evidence}
          </p>
        </li>
      ))}
    </ul>
  );
}
