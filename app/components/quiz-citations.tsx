import { inspectSourceText } from '@/lib/source-text';
import Link from 'next/link';
import type { IQuizCitation } from '@/lib/quiz-contract';

/** Keep source locators visible and disclose inspected evidence only on request. */
export default function QuizCitations({
  citations,
  sourceTitles,
}: {
  citations: IQuizCitation[];
  sourceTitles?: ReadonlyMap<string, string>;
}) {
  return (
    <ul className="my-3 grid list-none gap-3 p-0">
      {citations.map((citation, index) => {
        const excerpt = inspectSourceText(citation.evidence);
        const sourceTitle = sourceTitles?.get(citation.sourceId) ?? citation.sourceTitle;
        return (
          <li className="min-w-0" key={`${citation.sourceId}:${citation.position}:${index}`}>
            <Link
              prefetch={false}
              className="inline-flex min-h-11 max-w-full items-center wrap-anywhere font-semibold text-primary underline underline-offset-4"
              href={'/study/sources/' + citation.sourceId + '?position=' + citation.position}
            >
              {sourceTitle} · {citation.label}
            </Link>
            {/^Slide \d+$/.test(citation.label) && (
              <Link
                prefetch={false}
                className="ml-2 inline-flex min-h-11 items-center text-sm text-primary underline"
                href={
                  '/study/sources/' +
                  citation.sourceId +
                  '?position=' +
                  citation.position +
                  '&visual=1'
                }
              >
                Slide images
              </Link>
            )}
            {citation.evidence.trim() ? (
              <details className="rounded-lg border border-border bg-card px-3">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary">
                  Show source excerpt
                  <span className="sr-only">
                    {' '}
                    from {sourceTitle} · {citation.label}
                  </span>
                </summary>
                <div className="pb-3 text-sm wrap-anywhere">
                  {excerpt.quality === 'unreadable' ? (
                    <p className="m-0 text-muted-foreground">
                      This excerpt could not be read reliably. Open the source to check the original
                      or add a readable transcript to your materials.
                    </p>
                  ) : (
                    <>
                      {excerpt.quality === 'recovered' && (
                        <p className="text-muted-foreground">
                          Encoding artifacts repaired for display.
                        </p>
                      )}
                      <p className="m-0 whitespace-pre-wrap">
                        {citation.evidenceType === 'visual' && 'Visual interpretation · '}
                        {excerpt.text}
                      </p>
                    </>
                  )}
                </div>
              </details>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">No source excerpt was saved.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
