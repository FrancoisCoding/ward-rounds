import type { IAttemptView } from '@/lib/ward-contract';
import { AnswerBreakdown } from './answer-breakdown';

export function PartialCredit({ items }: { items?: IAttemptView['partialCredit'] }) {
  if (!items?.length) return null;
  return (
    <section aria-labelledby="partial-credit-heading" className="mb-4">
      <h3 id="partial-credit-heading">Items to revisit</h3>
      <ul className="grid list-none gap-2 p-0">
        {items.map(item => (
          <li key={item.id}>
            <details className="rounded-lg border border-ward-line bg-card px-3 py-1">
              <summary className="min-h-11 cursor-pointer py-2">
                {item.prompt} <strong>{item.score}% accuracy</strong>
              </summary>
              {item.breakdown && <AnswerBreakdown breakdown={item.breakdown} />}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
